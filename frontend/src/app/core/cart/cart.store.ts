import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Firestore } from '@angular/fire/firestore';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { AuthStore } from '../auth/auth.store';
import { cardPrice, Product } from '../catalog/catalog.models';
import { AnalyticsService } from '../analytics/analytics.service';
import { CatalogService } from '../catalog/catalog.service';
import { LocationStore } from '../location/location.store';
import { OrderService } from '../orders/order.service';
import {
  changedKeys,
  computeBill,
  DeliveryConfig,
  deliveryConfigFrom,
  lineKey,
  MAX_CART_LINES,
  MAX_QTY_PER_ITEM,
  mergeCarts,
  offerIdFor,
  repriceForArea,
  StoredLine,
  viewLines,
  withinLimits,
} from './cart.models';

interface CartState {
  lines: StoredLine[];
  /** Products the cart has read: null = no longer for sale. */
  products: Record<string, Product | null>;
  /** The account these lines belong to (users/{owner}/cart), null for a guest. */
  owner: string | null;
  /** Reading the account's cart after login. */
  syncing: boolean;
  /** The last write to users/{uid}/cart failed (retried). */
  syncError: boolean;
  delivery: DeliveryConfig | null;
}

const STORAGE_KEY = 'zyppi-cart';
const PUSH_DELAY_MS = 400;
const RETRY_MS = 5000;

/**
 * The cart. A guest's cart lives only in this browser (no Firestore
 * writes). After login it is merged into the account's cart,
 * users/{uid}/cart, which the app shares and placeOrder prices; from then on
 * every change is written there (debounced, one write per changed line).
 *
 * BUG-001: lines follow the delivery area. When the area changes each line
 * takes that area's best offer (repriceForArea) and the server copy is
 * re-keyed, so the cart never holds a seller who can't deliver there.
 */
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [], products: {}, owner: null, syncing: false, syncError: false, delivery: null }),
  withComputed((s) => {
    const loc = inject(LocationStore);
    const items = computed(() => {
      const products = s.products();
      return viewLines(s.lines(), (id) => (id in products ? products[id] : undefined), loc.areaId());
    });
    const bill = computed(() => computeBill(items(), s.delivery() ?? deliveryConfigFrom(undefined)));
    return {
      items,
      bill,
      count: computed(() => s.lines().reduce((n, l) => n + l.quantity, 0)),
      /** Lines that stop checkout: gone, sold out, or not read yet. */
      problems: computed(() => items().filter((i) => i.status !== 'ok')),
    };
  }),
  withMethods((store) => {
    const db = inject(Firestore);
    const catalog = inject(CatalogService);
    const orders = inject(OrderService);
    const loc = inject(LocationStore);
    const analytics = inject(AnalyticsService);
    const browser = isPlatformBrowser(inject(PLATFORM_ID));

    /** add_to_cart for one unit of a variant, at the shopper's area price. */
    function reportAdd(product: Product, variantId: string): void {
      const v = product.variants.find((x) => x.id === variantId);
      if (!v) return;
      const price = cardPrice(product, v, loc.areaId());
      analytics.track({ type: 'add_to_cart', item: { id: product.id, name: product.name, variant: v.label, pricePaise: price.pricePaise, quantity: 1 } });
    }

    const dirty = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight: Promise<void> | null = null;

    function persist(): void {
      if (!browser) return;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ owner: store.owner(), lines: store.lines() }));
      } catch {
        /* private mode / full: the cart still works for this visit */
      }
    }

    const lookup = (id: string) => {
      const p = store.products();
      return id in p ? p[id] : undefined;
    };

    /** Replace the lines; for an account, queue the changed docs. */
    function commit(next: StoredLine[]): void {
      const keys = changedKeys(store.lines(), next);
      if (!keys.length) return;
      patchState(store, { lines: next });
      persist();
      if (store.owner()) {
        keys.forEach((k) => dirty.add(k));
        schedule(PUSH_DELAY_MS);
      }
    }

    function schedule(ms: number): void {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void push(), ms);
    }

    /** Writes every queued key once: the line's current state, or a delete. */
    function push(): Promise<void> {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      return (inFlight ??= (async () => {
        const uid = store.owner();
        let failed = false;
        for (const key of [...dirty]) {
          if (!uid) break;
          dirty.delete(key);
          const line = store.lines().find((l) => lineKey(l) === key);
          const ref = doc(db, 'users', uid, 'cart', key);
          try {
            if (!line) await deleteDoc(ref);
            else
              await setDoc(ref, {
                productId: line.productId,
                quantity: line.quantity,
                ...(line.offerId ? { offerId: line.offerId, variantId: line.variantId } : {}),
                updatedAt: serverTimestamp(),
              });
          } catch {
            dirty.add(key);
            failed = true;
          }
        }
        patchState(store, { syncError: failed });
        if (failed) schedule(RETRY_MS);
      })().finally(() => (inFlight = null)));
    }

    /** Reads the products the cart names that this session hasn't read. */
    async function loadProducts(fresh = false): Promise<void> {
      const ids = [...new Set(store.lines().map((l) => l.productId))].filter((id) => fresh || !(id in store.products()));
      if (!ids.length) return;
      await catalog.productsByIds(ids, fresh);
      const add: Record<string, Product | null> = {};
      for (const id of ids) add[id] = catalog.known(id) ?? null;
      patchState(store, { products: { ...store.products(), ...add } });
    }

    /** Units of a variant in the cart (any seller). */
    function quantityOf(productId: string, variantId: string): number {
      return store.lines().filter((l) => l.productId === productId && l.variantId === variantId).reduce((n, l) => n + l.quantity, 0);
    }

    async function loadDelivery(): Promise<void> {
      patchState(store, { delivery: await orders.deliveryConfig() });
    }

    /** Sends queued changes now; resolves when users/{uid}/cart matches. Throws if a write keeps failing. */
    async function flush(): Promise<void> {
      for (let i = 0; i < 3 && (dirty.size || inFlight); i++) {
        await (inFlight ?? push());
      }
      if (dirty.size) throw new Error('CART_NOT_SYNCED');
    }

    return {
      persist,
      loadProducts,
      quantityOf,
      loadDelivery,
      flush,

      /** One more of a variant. False when the cart is at a limit. */
      add(product: Product, variantId: string): boolean {
        patchState(store, { products: { ...store.products(), [product.id]: product } });
        const lines = store.lines();
        const i = lines.findIndex((l) => l.productId === product.id && l.variantId === variantId);
        if (i >= 0) {
          if (quantityOf(product.id, variantId) >= MAX_QTY_PER_ITEM) return false;
          const next = lines.map((l, j) => (j === i ? { ...l, quantity: l.quantity + 1 } : l));
          const kept = withinLimits(next);
          if (kept.reduce((n, l) => n + l.quantity, 0) === lines.reduce((n, l) => n + l.quantity, 0)) return false;
          commit(kept);
          reportAdd(product, variantId);
          return true;
        }
        if (lines.length >= MAX_CART_LINES) return false;
        const areaId = loc.areaId();
        const line: StoredLine = { productId: product.id, variantId, offerId: areaId ? offerIdFor(product, variantId, areaId) : null, quantity: 1 };
        const next = withinLimits([...lines, line]);
        if (next.length === lines.length) return false;
        commit(next);
        reportAdd(product, variantId);
        return true;
      },

      /** One fewer of a variant (the last line holding it first). */
      removeOne(productId: string, variantId: string): void {
        const lines = store.lines();
        const i = lines.map((l) => l.productId === productId && l.variantId === variantId).lastIndexOf(true);
        if (i < 0) return;
        commit(lines.flatMap((l, j) => (j !== i ? [l] : l.quantity > 1 ? [{ ...l, quantity: l.quantity - 1 }] : [])));
      },

      setQuantity(key: string, quantity: number): void {
        const next = store.lines().flatMap((l) => (lineKey(l) !== key ? [l] : quantity > 0 ? [{ ...l, quantity }] : []));
        commit(withinLimits(next));
      },

      remove(key: string): void {
        commit(store.lines().filter((l) => lineKey(l) !== key));
      },

      /**
       * Before placing an order: current prices, the delivery address's
       * area offers, and the server copy up to date.
       */
      async prepare(areaId: string): Promise<void> {
        await Promise.all([loadProducts(true), loadDelivery()]);
        commit(repriceForArea(store.lines(), lookup, areaId));
        await flush();
      },

      /** After placeOrder: the server already deleted users/{uid}/cart in the order's transaction. */
      clearAfterOrder(): void {
        dirty.clear();
        patchState(store, { lines: [] });
        persist();
      },

      /** After login: this browser's guest cart merged into the account's, or the account's alone. */
      async syncAccount(uid: string): Promise<void> {
        patchState(store, { syncing: true });
        try {
          const snap = await getDocs(query(collection(db, 'users', uid, 'cart'), limit(MAX_CART_LINES + 1)));
          const server: StoredLine[] = snap.docs.flatMap((d) => {
            const x = d.data();
            const q = x['quantity'];
            if (typeof x['productId'] !== 'string' || typeof q !== 'number' || q <= 0) return [];
            const offerId = typeof x['offerId'] === 'string' ? x['offerId'] : null;
            return [{ productId: x['productId'], variantId: typeof x['variantId'] === 'string' ? x['variantId'] : d.id, offerId, quantity: q }];
          });
          // A guest's lines join the account; another account's leftovers never do.
          const fromGuest = store.owner() === null ? store.lines() : [];
          const merged = fromGuest.length ? mergeCarts(fromGuest, server) : server;
          for (const k of changedKeys(server, merged)) dirty.add(k);
          patchState(store, { lines: merged, owner: uid });
          persist();
          if (dirty.size) schedule(0);
        } finally {
          patchState(store, { syncing: false });
        }
      },

      /** Logged out: the account's cart stays on the account, not in this browser. */
      forgetAccount(): void {
        dirty.clear();
        patchState(store, { lines: [], owner: null });
        persist();
      },

      restore(): void {
        if (!browser) return;
        try {
          const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { owner?: unknown; lines?: unknown } | null;
          if (!saved || !Array.isArray(saved.lines)) return;
          const lines = (saved.lines as StoredLine[]).filter(
            (l) => typeof l?.productId === 'string' && typeof l.variantId === 'string' && typeof l.quantity === 'number' && (l.offerId === null || typeof l.offerId === 'string'),
          );
          patchState(store, { lines: withinLimits(lines), owner: typeof saved.owner === 'string' ? saved.owner : null });
        } catch {
          /* bad JSON: start empty */
        }
      },

      /** BUG-001: lines follow the area (no-op until products are read). */
      followArea(areaId: string): void {
        commit(repriceForArea(store.lines(), lookup, areaId));
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
      const auth = inject(AuthStore);
      const loc = inject(LocationStore);
      store.restore();

      // Session → whose cart this is.
      let syncedUid: string | null = null;
      effect(() => {
        const user = auth.user();
        if (!auth.ready() || !user) return;
        untracked(() => {
          if (user.isAnonymous) {
            syncedUid = null;
            if (store.owner()) store.forgetAccount();
            return;
          }
          if (syncedUid === user.uid) return;
          syncedUid = user.uid;
          store.syncAccount(user.uid).catch(() => {
            syncedUid = null; // retried on the next auth change or page load
          });
        });
      });

      // Read the products the cart names.
      effect(() => {
        store.lines();
        untracked(() => void store.loadProducts().catch(() => undefined));
      });

      // BUG-001: follow the delivery area.
      effect(() => {
        const areaId = loc.areaId();
        store.products();
        store.lines();
        if (!areaId || store.syncing()) return;
        untracked(() => store.followArea(areaId));
      });
    },
  }),
);
