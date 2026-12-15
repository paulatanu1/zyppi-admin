import { areaBestFrom, cardPrice, formatPaise, isItemVisible, percentOff, productFromDoc } from './catalog.models';
import { searchWords } from './catalog.service';

const doc = {
  name: 'Toned milk',
  categoryId: 'dairy',
  imageUrl: 'https://x/milk.png',
  variants: [{ id: 'v1', label: '500 ml', pricePaise: 2800, mrpPaise: 3000 }],
  areaBest: {
    chelyama: { v1: { offerId: 'o1', sellerId: 's1', sellerName: 'Shop A', pricePaise: 2600, mrpPaise: 3000, inStock: false } },
    broken: { v1: { pricePaise: 'x' } },
  },
};

describe('catalog models (ported from the app)', () => {
  it('parses a product and drops malformed areaBest entries', () => {
    const p = productFromDoc('p1', doc)!;
    expect(p.image).toBe('https://x/milk.png');
    expect(Object.keys(p.areaBest)).toEqual(['chelyama']);
    expect(p.areaBest['chelyama']['v1']).toEqual({
      offerId: 'o1', sellerId: 's1', sellerName: 'Shop A', pricePaise: 2600, mrpPaise: 3000, inStock: false, offerCount: 1,
    });
  });

  it('rejects a product without a name, category or valid variants', () => {
    expect(productFromDoc('x', { ...doc, name: '' })).toBeNull();
    expect(productFromDoc('x', { ...doc, variants: [{ id: 'v', label: 'l' }] })).toBeNull();
  });

  it('defaults areaBest fields like the app', () => {
    expect(areaBestFrom({ a: { v: { offerId: 'o', pricePaise: 100 } } })['a']['v']).toMatchObject({
      sellerId: 'zyppi', mrpPaise: 100, inStock: true, offerCount: 1,
    });
  });

  it('cardPrice: area best offer, else the variant price (in stock)', () => {
    const p = productFromDoc('p1', doc)!;
    const v = p.variants[0];
    expect(cardPrice(p, v, 'chelyama')).toEqual({ pricePaise: 2600, mrpPaise: 3000, inStock: false, sellerName: 'Shop A' });
    expect(cardPrice(p, v, 'kolkata')).toEqual({ pricePaise: 2800, mrpPaise: 3000, inStock: true, sellerName: null });
    expect(cardPrice(p, v, null).pricePaise).toBe(2800);
  });

  it('percent off rounds down and ignores missing MRP', () => {
    expect(percentOff({ pricePaise: 2600, mrpPaise: 3000, inStock: true, sellerName: null })).toBe(13);
    expect(percentOff({ pricePaise: 2600, mrpPaise: null, inStock: true, sellerName: null })).toBe(0);
  });

  it('formats paise as rupees', () => {
    expect(formatPaise(4000)).toBe('₹40');
    expect(formatPaise(12345)).toBe('₹123.45');
  });

  it('home items: window, areas and switch', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    const item = { id: 'i', data: {}, startAt: null, endAt: null, serviceAreaIds: [] as string[], isActive: true };
    expect(isItemVisible(item, now, null)).toBe(true);
    expect(isItemVisible({ ...item, isActive: false }, now, null)).toBe(false);
    expect(isItemVisible({ ...item, startAt: new Date('2026-12-17') }, now, null)).toBe(false);
    expect(isItemVisible({ ...item, endAt: now }, now, null)).toBe(false);
    expect(isItemVisible({ ...item, serviceAreaIds: ['a'] }, now, null)).toBe(false);
    expect(isItemVisible({ ...item, serviceAreaIds: ['a'] }, now, 'a')).toBe(true);
  });

  it('search words: lower case, punctuation removed', () => {
    expect(searchWords('  Amul, Toned-Milk! ')).toEqual(['amul', 'toned', 'milk']);
  });

  // Same normalisation as the server's productKeywords (functions/src/shared/keywords.ts):
  // vowel signs (Unicode marks) become spaces on both sides, so a typed
  // Bengali name still matches the stored keyword prefix.
  it('normalises Bengali exactly like the stored keywords', () => {
    const serverNormalise = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    expect(searchWords('দুধ').join(' ')).toBe(serverNormalise('দুধ'));
  });
});
