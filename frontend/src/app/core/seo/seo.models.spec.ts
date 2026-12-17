import { categoryProducts, productDescription, productJsonLd, snapshotFrom } from './seo.models';

const raw = {
  generatedAt: '2026-12-17T00:00:00Z',
  products: [
    { id: 'p2', data: { name: 'Toned milk', categoryId: 'dairy', isActive: true, variants: [{ id: 'v', label: '500 ml', pricePaise: 2800 }] } },
    { id: 'p1', data: { name: 'Butter', categoryId: 'dairy', isActive: true, description: 'Salted butter', variants: [{ id: 'v', label: '100 g', pricePaise: 5600 }] } },
    { id: 'off', data: { name: 'Old', categoryId: 'dairy', isActive: false, variants: [{ id: 'v', label: 'x', pricePaise: 1 }] } },
    { id: 'bad', data: { name: 'Broken', categoryId: 'dairy', isActive: true, variants: [] } },
  ],
  categories: [
    { id: 'b', data: { name: 'Bakery', sortOrder: 2 } },
    { id: 'dairy', data: { name: 'Dairy', sortOrder: 1 } },
  ],
};

describe('SEO snapshot', () => {
  it('keeps active, valid products and orders categories like the app', () => {
    const s = snapshotFrom(raw);
    expect([...s.products.keys()].sort()).toEqual(['p1', 'p2']);
    expect(s.categories.map((c) => c.id)).toEqual(['dairy', 'b']);
    expect(snapshotFrom(null).products.size).toBe(0);
  });

  it('lists a category\'s products by name', () => {
    expect(categoryProducts(snapshotFrom(raw), 'dairy').map((p) => p.name)).toEqual(['Butter', 'Toned milk']);
  });

  it('describes a product with its build-time price', () => {
    const s = snapshotFrom(raw);
    expect(productDescription(s.products.get('p1')!)).toBe('Salted butter. From ₹56 on Zyppi.');
    expect(productDescription(s.products.get('p2')!)).toBe('Toned milk (500 ml) delivered from stores near you. From ₹28 on Zyppi.');
  });

  it('writes Product JSON-LD in rupees', () => {
    const ld = productJsonLd(snapshotFrom(raw).products.get('p1')!, 'https://zyppi.in/p/p1') as { offers: Record<string, unknown> };
    expect(ld.offers).toMatchObject({ price: '56.00', priceCurrency: 'INR', url: 'https://zyppi.in/p/p1' });
  });
});
