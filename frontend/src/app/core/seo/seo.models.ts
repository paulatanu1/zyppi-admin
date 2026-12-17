import { InjectionToken } from '@angular/core';
import { Category, categoryFromDoc, formatPaise, Product, productFromDoc } from '../catalog/catalog.models';

/** The live site's address (canonical links, sitemap, share tags). */
export const SITE = 'https://zyppi.in';
/** Share image when a page has none of its own. */
export const DEFAULT_SHARE_IMAGE = `${SITE}/zyppi-share.png`;

/**
 * The catalog as read at build time (scripts/catalog-snapshot.mjs). Only
 * the server render has it (SEO_SNAPSHOT is null in the browser); pages
 * hand what they used to the browser through TransferState.
 */
export interface SeoSnapshot {
  generatedAt: string | null;
  products: Map<string, Product>;
  categories: Category[];
}

export const SEO_SNAPSHOT = new InjectionToken<SeoSnapshot | null>('SEO_SNAPSHOT', { providedIn: 'root', factory: () => null });

interface RawDoc {
  id: string;
  data: Record<string, unknown>;
}

/** seo-data/catalog.json → snapshot, through the app's own parsers (active products only). */
export function snapshotFrom(raw: { generatedAt?: string | null; products?: RawDoc[]; categories?: RawDoc[] } | null): SeoSnapshot {
  const products = new Map<string, Product>();
  for (const d of raw?.products ?? []) {
    if (d.data?.['isActive'] !== true) continue;
    const p = productFromDoc(d.id, d.data);
    if (p && p.variants.length) products.set(p.id, p);
  }
  const categories = (raw?.categories ?? [])
    .map((d) => ({ c: categoryFromDoc(d.id, d.data), order: typeof d.data['sortOrder'] === 'number' ? d.data['sortOrder'] : 0 }))
    .filter((x): x is { c: Category; order: number } => !!x.c)
    .sort((a, b) => a.order - b.order)
    .map((x) => x.c);
  return { generatedAt: raw?.generatedAt ?? null, products, categories };
}

/** Product JSON-LD (schema.org) with the price known at build time; the page shows live prices. */
export function productJsonLd(p: Product, url: string): Record<string, unknown> {
  const v = p.variants[0];
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    sku: p.id,
    ...(p.image ? { image: [p.image] } : {}),
    ...(p.description ? { description: p.description.slice(0, 500) } : {}),
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'INR',
      price: (v.pricePaise / 100).toFixed(2),
      availability: 'https://schema.org/InStock',
      seller: { '@type': 'Organization', name: 'Zyppi' },
    },
  };
}

/** One-line description for search results and link previews. */
export function productDescription(p: Product): string {
  const v = p.variants[0];
  const text = p.description?.trim() || `${p.name}${v ? ` (${v.label})` : ''} delivered from stores near you`;
  const base = /[.!?]$/.test(text) ? text : `${text}.`;
  return `${base}${v ? ` From ${formatPaise(v.pricePaise)} on Zyppi.` : ''}`.slice(0, 160);
}

/** Top-level category with its active products (by name, at most 100: the page's own limit). */
export function categoryProducts(snapshot: SeoSnapshot, categoryId: string): Product[] {
  return [...snapshot.products.values()]
    .filter((p) => p.categoryId === categoryId)
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 100);
}
