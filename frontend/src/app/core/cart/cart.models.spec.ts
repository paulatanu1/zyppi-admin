import { Product, productFromDoc } from '../catalog/catalog.models';
import {
  changedKeys,
  computeBill,
  deliveryConfigFrom,
  lineKey,
  mergeCarts,
  repriceForArea,
  StoredLine,
  viewLines,
  walletToApply,
  withinLimits,
} from './cart.models';

const milk = productFromDoc('milk', {
  name: 'Toned milk',
  categoryId: 'dairy',
  variants: [
    { id: 'm500', label: '500 ml', pricePaise: 2800, mrpPaise: 3000 },
    { id: 'm1', label: '1 l', pricePaise: 5400 },
  ],
  areaBest: {
    chelyama: { m500: { offerId: 'shopA_chelyama_m500', sellerId: 'shopA', sellerName: 'Shop A', pricePaise: 2600, mrpPaise: 3000 } },
    kolkata: { m500: { offerId: 'shopB_kolkata_m500', sellerId: 'shopB', sellerName: 'Shop B', pricePaise: 2700, mrpPaise: 3000, inStock: false } },
  },
})!;
const products = new Map<string, Product | null>([['milk', milk], ['gone', null]]);
const lookup = (id: string) => products.get(id);
const line = (over: Partial<StoredLine> = {}): StoredLine => ({ productId: 'milk', variantId: 'm500', offerId: null, quantity: 1, ...over });
const cfg = deliveryConfigFrom({ feePaise: 1000, freeAbovePaise: 20000, minOrderPaise: 1000, handlingFeePaise: 700 });

describe('cart rules (ported from the app and quote.ts)', () => {
  it('keys a line by its offer, else its variant (the cart doc id)', () => {
    expect(lineKey(line())).toBe('m500');
    expect(lineKey(line({ offerId: 'o1' }))).toBe('o1');
  });

  it('keeps the server limits: 5 per variant across sellers, 50 units', () => {
    const out = withinLimits([line({ quantity: 4 }), line({ offerId: 'o1', quantity: 3 }), line({ variantId: 'm1', quantity: 9 })]);
    expect(out.map((l) => l.quantity)).toEqual([4, 1, 5]);
    const many = Array.from({ length: 12 }, (_, i) => line({ variantId: `v${i}`, quantity: 5 }));
    expect(withinLimits(many).reduce((s, l) => s + l.quantity, 0)).toBe(50);
  });

  it('merges a guest cart into the account cart: larger quantity, account order first', () => {
    const server = [line({ variantId: 'm1', quantity: 2 }), line({ quantity: 1 })];
    const local = [line({ quantity: 3 }), line({ productId: 'bread', variantId: 'b1', quantity: 1 })];
    expect(mergeCarts(local, server)).toEqual([
      line({ variantId: 'm1', quantity: 2 }),
      line({ quantity: 3 }),
      line({ productId: 'bread', variantId: 'b1', quantity: 1 }),
    ]);
  });

  it('BUG-001: moving area swaps each line to that area\'s best offer', () => {
    const inChelyama = repriceForArea([line({ quantity: 2 })], lookup, 'chelyama');
    expect(inChelyama).toEqual([line({ offerId: 'shopA_chelyama_m500', quantity: 2 })]);
    // Shop A doesn't serve Kolkata: the line moves to Shop B there.
    const inKolkata = repriceForArea(inChelyama, lookup, 'kolkata');
    expect(inKolkata).toEqual([line({ offerId: 'shopB_kolkata_m500', quantity: 2 })]);
    // No seller listed in an area: Zyppi's own stock at the variant price.
    expect(repriceForArea(inKolkata, lookup, 'purulia')).toEqual([line({ quantity: 2 })]);
  });

  it('BUG-001: two lines that become the same offer are combined within the limit', () => {
    const out = repriceForArea([line({ quantity: 3 }), line({ offerId: 'old', quantity: 4 })], lookup, 'chelyama');
    expect(out).toEqual([line({ offerId: 'shopA_chelyama_m500', quantity: 5 })]);
  });

  it('leaves unread and gone products alone when repricing', () => {
    const lines = [line({ productId: 'unknown', offerId: 'x' }), line({ productId: 'gone', offerId: 'y' })];
    expect(repriceForArea(lines, lookup, 'chelyama')).toEqual(lines);
  });

  it('lists the keys to write after a change, old and new', () => {
    const before = [line({ quantity: 2 }), line({ variantId: 'm1' })];
    const after = [line({ offerId: 'o1', quantity: 2 }), line({ variantId: 'm1' })];
    expect(changedKeys(before, after).sort()).toEqual(['m500', 'o1']);
  });

  it('shows area prices, sold-out and gone lines', () => {
    const [a, b, c, d] = viewLines(
      [line({ offerId: 'shopA_chelyama_m500' }), line({ offerId: 'shopB_kolkata_m500' }), line({ productId: 'gone' }), line({ productId: 'later' })],
      lookup,
      'chelyama',
    );
    expect(a).toMatchObject({ status: 'ok', pricePaise: 2600, sellerName: 'Shop A', unit: '500 ml' });
    expect(b).toMatchObject({ status: 'sold-out', pricePaise: 2700 });
    expect(c.status).toBe('gone');
    expect(d.status).toBe('loading');
  });

  it('bill: delivery fee below free-delivery, handling fee, minimum order', () => {
    const items = viewLines([line({ variantId: 'm1', quantity: 2 })], lookup, null);
    expect(computeBill(items, cfg)).toEqual({
      itemTotalPaise: 10800, mrpTotalPaise: 10800, savingsPaise: 0, deliveryFeePaise: 1000, handlingFeePaise: 700,
      totalPaise: 12500, minOrderShortPaise: 0, freeDeliveryShortPaise: 9200,
    });
    const big = viewLines([line({ variantId: 'm1', quantity: 4 })], lookup, null);
    expect(computeBill(big, cfg)).toMatchObject({ deliveryFeePaise: 0, totalPaise: 21600 + 700, freeDeliveryShortPaise: 0 });
    expect(computeBill([], cfg).totalPaise).toBe(0);
  });

  it('reads config/delivery like the server: missing = free, handling ₹5', () => {
    expect(deliveryConfigFrom(undefined)).toEqual({ feePaise: 0, freeAbovePaise: 0, minOrderPaise: 0, handlingFeePaise: 500 });
    expect(deliveryConfigFrom({ handlingFeePaise: 0, feePaise: -5 })).toMatchObject({ handlingFeePaise: 0, feePaise: 0 });
  });

  it('uses the wallet up to the total', () => {
    expect(walletToApply(5000, 12500, true)).toBe(5000);
    expect(walletToApply(50000, 12500, true)).toBe(12500);
    expect(walletToApply(5000, 12500, false)).toBe(0);
  });
});
