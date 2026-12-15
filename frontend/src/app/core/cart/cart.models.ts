/**
 * Cart rules, ported from the customer app and the order functions so the
 * web cart behaves like the app's and placeOrder never sees a cart it
 * would refuse for a reason the screen could have shown:
 * - lib/core/cart/application/cart_provider.dart (keys, merge, limits)
 * - lib/core/cart/domain/bill_calculator.dart, lib/core/domain/delivery_config.dart
 * - functions/src/orders/quote.ts (MAX_QTY_PER_ITEM, MAX_UNITS_PER_ORDER, MAX_CART_LINES)
 * - functions/src/orders/delivery_config.ts (deliveryConfigFrom)
 * Money is integer paise.
 */
import { Product } from '../catalog/catalog.models';

export const MAX_QTY_PER_ITEM = 5;
export const MAX_UNITS_PER_ORDER = 50;
export const MAX_CART_LINES = 100;
export const DEFAULT_HANDLING_FEE_PAISE = 500;

/**
 * One cart line as stored (localStorage, and users/{uid}/cart/{key} for an
 * account). offerId is the area's best offer (products.areaBest), as the app
 * sends it; null means Zyppi's own stock priced at the variant price.
 */
export interface StoredLine {
  productId: string;
  variantId: string;
  offerId: string | null;
  quantity: number;
}

/** The cart doc id: the offer for a seller's line, else the variant (firestore.rules /users/{uid}/cart). */
export const lineKey = (l: Pick<StoredLine, 'offerId' | 'variantId'>): string => l.offerId ?? l.variantId;

export type LineStatus = 'ok' | 'loading' | 'sold-out' | 'gone';

/** A line with what the cart page shows. */
export interface CartItemView extends StoredLine {
  key: string;
  status: LineStatus;
  name: string;
  unit: string;
  image: string | null;
  pricePaise: number;
  mrpPaise: number;
  sellerName: string | null;
}

/** Products by id: undefined = not read yet, null = inactive or deleted. */
export type ProductLookup = (id: string) => Product | null | undefined;

/** The offer a line should carry in an area: that area's best offer for the variant, if any. */
export function offerIdFor(product: Product, variantId: string, areaId: string): string | null {
  return product.areaBest[areaId]?.[variantId]?.offerId ?? null;
}

/**
 * Per variant at most 5 units (across sellers), at most 50 units and 100
 * lines in all: the server's limits. Lines over a limit are cut down or
 * dropped, in order.
 */
export function withinLimits(lines: readonly StoredLine[]): StoredLine[] {
  const perVariant = new Map<string, number>();
  let total = 0;
  const out: StoredLine[] = [];
  for (const l of lines) {
    if (out.length >= MAX_CART_LINES) break;
    const used = perVariant.get(l.variantId) ?? 0;
    const q = Math.min(Math.trunc(l.quantity), MAX_QTY_PER_ITEM - used, MAX_UNITS_PER_ORDER - total);
    if (q <= 0) continue;
    perVariant.set(l.variantId, used + q);
    total += q;
    out.push({ ...l, quantity: q });
  }
  return out;
}

/** Lines with the same key become one (quantities added), first position kept. */
function combine(lines: readonly StoredLine[]): StoredLine[] {
  const byKey = new Map<string, StoredLine>();
  for (const l of lines) {
    const k = lineKey(l);
    const seen = byKey.get(k);
    byKey.set(k, seen ? { ...seen, quantity: seen.quantity + l.quantity } : { ...l });
  }
  return [...byKey.values()];
}

/**
 * A guest's cart (this browser) and the account's cart (users/{uid}/cart,
 * shared with the app) after logging in: every line of both, the larger
 * quantity where both have it, within the limits. The account's lines come
 * first so the app's cart keeps its order.
 */
export function mergeCarts(local: readonly StoredLine[], server: readonly StoredLine[]): StoredLine[] {
  const merged = new Map<string, StoredLine>();
  for (const l of [...server, ...local]) {
    const k = lineKey(l);
    const seen = merged.get(k);
    merged.set(k, seen ? { ...seen, quantity: Math.max(seen.quantity, l.quantity) } : { ...l });
  }
  return withinLimits([...merged.values()]);
}

/**
 * BUG-001: the cart follows the delivery area. Each line takes the new
 * area's best offer for its variant (a seller who doesn't serve the new
 * area is never kept), or Zyppi's own stock when that area has none. Lines
 * whose product isn't read yet are left as they are; gone products are kept
 * so the cart can say so.
 */
export function repriceForArea(lines: readonly StoredLine[], products: ProductLookup, areaId: string): StoredLine[] {
  const moved = lines.map((l) => {
    const p = products(l.productId);
    if (!p || !p.variants.some((v) => v.id === l.variantId)) return l;
    const offerId = offerIdFor(p, l.variantId, areaId);
    return offerId === l.offerId ? l : { ...l, offerId };
  });
  return withinLimits(combine(moved));
}

/** Keys whose stored line differs between two carts (added, removed, re-keyed or new quantity). */
export function changedKeys(before: readonly StoredLine[], after: readonly StoredLine[]): string[] {
  const a = new Map(before.map((l) => [lineKey(l), l]));
  const b = new Map(after.map((l) => [lineKey(l), l]));
  const keys = new Set([...a.keys(), ...b.keys()]);
  return [...keys].filter((k) => {
    const x = a.get(k);
    const y = b.get(k);
    return !x || !y || x.quantity !== y.quantity || x.productId !== y.productId || x.variantId !== y.variantId;
  });
}

/** What the cart shows for each line: current name, photo, price and stock in the area. */
export function viewLines(lines: readonly StoredLine[], products: ProductLookup, areaId: string | null): CartItemView[] {
  return lines.map((l) => {
    const p = products(l.productId);
    const base = { ...l, key: lineKey(l), name: 'Item', unit: '', image: null, pricePaise: 0, mrpPaise: 0, sellerName: null };
    if (p === undefined) return { ...base, status: 'loading' };
    const variant = p?.variants.find((v) => v.id === l.variantId);
    if (!p || !variant) return { ...base, name: p?.name ?? 'Item', status: 'gone' };
    const named = { ...base, name: p.name, unit: variant.label, image: p.image };
    // The line's own offer, in this area or (no area chosen) wherever it is listed.
    const best = l.offerId
      ? (areaId ? p.areaBest[areaId]?.[l.variantId] : undefined)?.offerId === l.offerId
        ? p.areaBest[areaId!][l.variantId]
        : Object.values(p.areaBest).map((a) => a[l.variantId]).find((o) => o?.offerId === l.offerId)
      : undefined;
    if (l.offerId && !best) return { ...named, status: 'gone' };
    if (best) {
      return {
        ...named,
        pricePaise: best.pricePaise,
        mrpPaise: Math.max(best.mrpPaise, best.pricePaise),
        sellerName: best.sellerName || null,
        status: best.inStock ? 'ok' : 'sold-out',
      };
    }
    return {
      ...named,
      pricePaise: variant.pricePaise,
      mrpPaise: Math.max(variant.mrpPaise ?? variant.pricePaise, variant.pricePaise),
      status: 'ok',
    };
  });
}

/** config/delivery, read the way quoteOrder reads it (missing = free, handling fee ₹5). */
export interface DeliveryConfig {
  feePaise: number;
  freeAbovePaise: number;
  minOrderPaise: number;
  handlingFeePaise: number;
}

export function deliveryConfigFrom(d: Record<string, unknown> | undefined): DeliveryConfig {
  const paise = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0);
  const h = d?.['handlingFeePaise'];
  return {
    feePaise: paise(d?.['feePaise']),
    freeAbovePaise: paise(d?.['freeAbovePaise']),
    minOrderPaise: paise(d?.['minOrderPaise']),
    handlingFeePaise: typeof h === 'number' && Number.isInteger(h) && h >= 0 ? h : DEFAULT_HANDLING_FEE_PAISE,
  };
}

export interface Bill {
  itemTotalPaise: number;
  mrpTotalPaise: number;
  savingsPaise: number;
  deliveryFeePaise: number;
  handlingFeePaise: number;
  /** Sent to placeOrder as expectedTotalPaise (before the wallet). */
  totalPaise: number;
  /** How much more is needed for the minimum order (0 = met). */
  minOrderShortPaise: number;
  /** How much more for free delivery (0 = free already, or no such offer). */
  freeDeliveryShortPaise: number;
}

/** BillCalculator.calculate with no tip or coupon (not on the web yet). Lines that can't be bought don't count. */
export function computeBill(items: readonly CartItemView[], cfg: DeliveryConfig): Bill {
  const priced = items.filter((i) => i.status === 'ok' || i.status === 'sold-out');
  if (!priced.length) {
    return { itemTotalPaise: 0, mrpTotalPaise: 0, savingsPaise: 0, deliveryFeePaise: 0, handlingFeePaise: 0, totalPaise: 0, minOrderShortPaise: 0, freeDeliveryShortPaise: 0 };
  }
  const itemTotal = priced.reduce((s, i) => s + i.pricePaise * i.quantity, 0);
  const mrpTotal = priced.reduce((s, i) => s + i.mrpPaise * i.quantity, 0);
  const deliveryFee = cfg.freeAbovePaise === 0 || itemTotal >= cfg.freeAbovePaise ? 0 : cfg.feePaise;
  return {
    itemTotalPaise: itemTotal,
    mrpTotalPaise: mrpTotal,
    savingsPaise: mrpTotal - itemTotal,
    deliveryFeePaise: deliveryFee,
    handlingFeePaise: cfg.handlingFeePaise,
    totalPaise: itemTotal + deliveryFee + cfg.handlingFeePaise,
    minOrderShortPaise: Math.max(cfg.minOrderPaise - itemTotal, 0),
    freeDeliveryShortPaise: cfg.feePaise > 0 && cfg.freeAbovePaise > 0 ? Math.max(cfg.freeAbovePaise - itemTotal, 0) : 0,
  };
}

/** How much of the balance an order uses: as much as it can, up to the total (wallet/model.ts). */
export function walletToApply(balancePaise: number, totalPaise: number, use: boolean): number {
  if (!use || balancePaise <= 0 || totalPaise <= 0) return 0;
  return Math.min(balancePaise, totalPaise);
}
