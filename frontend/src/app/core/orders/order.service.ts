import { inject, Injectable } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Firestore } from '@angular/fire/firestore';
import { Functions } from '@angular/fire/functions';
import {
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { DeliveryConfig, deliveryConfigFrom } from '../cart/cart.models';
import {
  Address,
  addressFromDoc,
  AddressInput,
  DeliverySlot,
  Order,
  orderFromDoc,
  slotFromDoc,
  WalletEntry,
  walletEntryFromDoc,
} from './order.models';

/** The app's recentOrdersLimit. Older orders: "Load more" is not needed yet. */
export const ORDERS_LIMIT = 50;
/** Wallet history page size. */
export const WALLET_PAGE = 20;
/** Saved addresses read per account (the app has no paging either). */
export const ADDRESSES_LIMIT = 20;

export interface PlaceOrderRequest {
  addressId: string;
  deliverySlotId: string;
  paymentMethod: string;
  useWallet: boolean;
  walletBalancePaise: number | null;
  expectedTotalPaise: number;
}

/**
 * Account data for checkout, orders and the account page. Each read is
 * bounded; the only live listener is one order document (watchOrder),
 * closed by the page that opened it. Orders are written only by Cloud
 * Functions (placeOrder, cancelMyOrder), never from here.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly db = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly fns = inject(Functions);

  private delivery$?: Promise<DeliveryConfig>;
  private slots$?: Promise<DeliverySlot[]>;

  private uid(): string {
    const u = this.auth.currentUser;
    if (!u || u.isAnonymous) throw new Error('ACCOUNT_REQUIRED');
    return u.uid;
  }

  /** config/delivery (public, once per session). */
  deliveryConfig(): Promise<DeliveryConfig> {
    return (this.delivery$ ??= getDoc(doc(this.db, 'config', 'delivery'))
      .then((s) => deliveryConfigFrom(s.data()))
      .catch((e) => {
        this.delivery$ = undefined;
        throw e;
      }));
  }

  /** Active delivery slots, soonest first (5 today). */
  slots(): Promise<DeliverySlot[]> {
    return (this.slots$ ??= getDocs(query(collection(this.db, 'deliverySlots'), where('isActive', '==', true)))
      .then((s) =>
        s.docs
          .map((d) => slotFromDoc(d.id, d.data()))
          .filter((x): x is DeliverySlot => !!x)
          .sort((a, b) => a.etaMinutes - b.etaMinutes),
      )
      .catch((e) => {
        this.slots$ = undefined;
        throw e;
      }));
  }

  // ---- addresses (users/{uid}/addresses) ----

  async addresses(): Promise<Address[]> {
    const snap = await getDocs(query(collection(this.db, 'users', this.uid(), 'addresses'), limit(ADDRESSES_LIMIT)));
    return snap.docs
      .map((d) => addressFromDoc(d.id, d.data()))
      .filter((a): a is Address => !!a)
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.label.localeCompare(b.label));
  }

  /**
   * Adds (id null) or updates an address. Making it the default clears the
   * flag on the others in the same batch, like the app.
   */
  async saveAddress(id: string | null, input: AddressInput, others: readonly Address[]): Promise<string> {
    const uid = this.uid();
    const col = collection(this.db, 'users', uid, 'addresses');
    const ref = id ? doc(col, id) : doc(col);
    const batch = writeBatch(this.db);
    const data = {
      label: input.label.trim().slice(0, 60),
      line1: input.line1.trim().slice(0, 300),
      area: input.area.trim(),
      city: input.city.trim(),
      state: input.state.trim(),
      postalCode: input.postalCode.trim(),
      landmark: input.landmark?.trim() ? input.landmark.trim().slice(0, 200) : null,
      lat: input.lat,
      lng: input.lng,
      serviceAreaId: input.serviceAreaId,
      isDefault: input.isDefault,
      updatedAt: serverTimestamp(),
      ...(id ? {} : { createdAt: serverTimestamp() }),
    };
    batch.set(ref, data, { merge: true });
    if (input.isDefault) {
      for (const o of others) {
        if (o.id !== ref.id && o.isDefault) batch.update(doc(col, o.id), { isDefault: false, updatedAt: serverTimestamp() });
      }
    }
    await batch.commit();
    return ref.id;
  }

  deleteAddress(id: string): Promise<void> {
    return deleteDoc(doc(this.db, 'users', this.uid(), 'addresses', id));
  }

  // ---- orders ----

  /** placeOrder (COD or Wallet). The server prices users/{uid}/cart; push the cart first. */
  async placeOrder(req: PlaceOrderRequest): Promise<string> {
    const call = httpsCallable<Record<string, unknown>, { orderId: string }>(this.fns, 'placeOrder');
    const res = await call({
      addressId: req.addressId,
      deliverySlotId: req.deliverySlotId,
      paymentMethod: req.paymentMethod,
      tipPaise: 0,
      useWallet: req.useWallet,
      ...(req.walletBalancePaise !== null ? { walletBalancePaise: req.walletBalancePaise } : {}),
      expectedTotalPaise: req.expectedTotalPaise,
    });
    return res.data.orderId;
  }

  /** The newest orders (index: userId, placedAt desc). One read, no listener. */
  async myOrders(): Promise<Order[]> {
    const snap = await getDocs(
      query(collection(this.db, 'orders'), where('userId', '==', this.uid()), orderBy('placedAt', 'desc'), limit(ORDERS_LIMIT)),
    );
    return snap.docs.map((d) => orderFromDoc(d.id, d.data()));
  }

  /** One order, live. Returns the function that stops listening. */
  watchOrder(id: string, next: (o: Order | null) => void, fail: (e: unknown) => void): () => void {
    return onSnapshot(
      doc(this.db, 'orders', id),
      (s: DocumentSnapshot) => next(s.exists() ? orderFromDoc(s.id, s.data() ?? {}) : null),
      fail,
    );
  }

  async cancelOrder(orderId: string, reason: string): Promise<void> {
    await httpsCallable(this.fns, 'cancelMyOrder')({ orderId, reason });
  }

  // ---- wallet (users/{uid}/wallet, newest first) ----

  async walletPage(after: QueryDocumentSnapshot | null): Promise<{ entries: WalletEntry[]; last: QueryDocumentSnapshot | null; more: boolean }> {
    const base = [orderBy('at', 'desc'), ...(after ? [startAfter(after)] : []), limit(WALLET_PAGE)] as const;
    const snap = await getDocs(query(collection(this.db, 'users', this.uid(), 'wallet'), ...base));
    return {
      entries: snap.docs.map((d) => walletEntryFromDoc(d.id, d.data())),
      last: snap.docs.at(-1) ?? null,
      more: snap.size === WALLET_PAGE,
    };
  }
}
