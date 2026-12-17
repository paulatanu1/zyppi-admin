/**
 * Catalog models and rules, ported from the customer app so the web shows
 * the same prices and stock:
 * - lib/core/domain/{category,product,product_variant,service_area,home_section*}.dart
 * - lib/core/data/firebase_catalog_repository_impl.dart (productFromDoc, _areaBest)
 * - lib/core/marketplace/application/marketplace_providers.dart (cardPrice, variantInStock)
 * Money is integer paise everywhere; format only in templates (formatPaise).
 */

export interface Category {
  id: string;
  name: string;
  image: string | null;
  colorHex: string | null;
  parentId: string | null;
}

export interface ProductVariant {
  id: string;
  label: string;
  pricePaise: number;
  mrpPaise: number | null;
}

/** The top offer for a variant in an area (products/{id}.areaBest[area][variant]). */
export interface BestOffer {
  offerId: string;
  sellerId: string;
  sellerName: string;
  pricePaise: number;
  mrpPaise: number;
  inStock: boolean;
  offerCount: number;
}

export interface Product {
  id: string;
  name: string;
  image: string | null;
  description: string | null;
  categoryId: string;
  subcategoryId: string | null;
  variants: ProductVariant[];
  areaBest: Record<string, Record<string, BestOffer>>;
}

export interface ServiceArea {
  id: string;
  name: string;
  isActive: boolean;
  centerLat: number | null;
  centerLng: number | null;
  radiusMeters: number | null;
}

export interface HomeSectionItem {
  id: string;
  data: Record<string, unknown>;
  startAt: Date | null;
  endAt: Date | null;
  serviceAreaIds: string[];
  isActive: boolean;
}

export interface HomeSection {
  id: string;
  type: string;
  title: string | null;
  subtitle: string | null;
  config: Record<string, unknown>;
  items: HomeSectionItem[];
}

type Data = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function categoryFromDoc(id: string, d: Data): Category | null {
  const name = str(d['name']);
  if (!name) return null;
  return { id, name, image: str(d['imageUrl']), colorHex: str(d['colorHex']), parentId: str(d['parentId']) };
}

/** A product document, or null when malformed (one bad doc never empties a list). */
export function productFromDoc(id: string, d: Data): Product | null {
  const name = str(d['name']);
  const categoryId = str(d['categoryId']);
  if (!name || !categoryId || !Array.isArray(d['variants'])) return null;
  const variants: ProductVariant[] = [];
  for (const v of d['variants'] as Data[]) {
    const vid = str(v?.['id']);
    const label = str(v?.['label']);
    const price = num(v?.['pricePaise']);
    if (!vid || !label || price === null) return null;
    variants.push({ id: vid, label, pricePaise: Math.trunc(price), mrpPaise: num(v['mrpPaise']) });
  }
  return {
    id,
    name,
    image: str(d['imageUrl']),
    description: str(d['description']),
    categoryId,
    subcategoryId: str(d['subcategoryId']),
    variants,
    areaBest: areaBestFrom(d['areaBest']),
  };
}

/** products/{id}.areaBest; malformed entries are dropped (the variant price is shown instead). */
export function areaBestFrom(raw: unknown): Product['areaBest'] {
  const out: Product['areaBest'] = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [area, variants] of Object.entries(raw as Data)) {
    if (!variants || typeof variants !== 'object') continue;
    const byVariant: Record<string, BestOffer> = {};
    for (const [variant, best] of Object.entries(variants as Data)) {
      const b = best as Data | null;
      if (!b || typeof b !== 'object' || typeof b['offerId'] !== 'string' || typeof b['pricePaise'] !== 'number') continue;
      const price = Math.trunc(b['pricePaise']);
      byVariant[variant] = {
        offerId: b['offerId'],
        sellerId: str(b['sellerId']) ?? 'zyppi',
        sellerName: typeof b['sellerName'] === 'string' ? b['sellerName'] : '',
        pricePaise: price,
        mrpPaise: Math.trunc(num(b['mrpPaise']) ?? price),
        inStock: b['inStock'] !== false,
        offerCount: Math.trunc(num(b['offerCount']) ?? 1),
      };
    }
    if (Object.keys(byVariant).length) out[area] = byVariant;
  }
  return out;
}

export function serviceAreaFromDoc(id: string, d: Data): ServiceArea | null {
  const name = str(d['name']);
  if (!name) return null;
  return {
    id,
    name,
    isActive: d['isActive'] !== false,
    centerLat: num(d['centerLat']),
    centerLng: num(d['centerLng']),
    radiusMeters: num(d['radiusMeters']),
  };
}

const toDate = (v: unknown): Date | null => {
  if (v && typeof v === 'object' && 'toDate' in v && typeof (v as { toDate: unknown }).toDate === 'function') {
    return (v as { toDate(): Date }).toDate();
  }
  return null;
};

export function homeSectionFromDoc(id: string, d: Data): HomeSection | null {
  const type = str(d['type']);
  if (!type) return null;
  const items = (Array.isArray(d['items']) ? (d['items'] as Data[]) : []).flatMap((i): HomeSectionItem[] => {
    const iid = str(i?.['id']);
    if (!iid) return [];
    return [{
      id: iid,
      data: (i['data'] as Data) ?? {},
      startAt: toDate(i['startAt']),
      endAt: toDate(i['endAt']),
      serviceAreaIds: Array.isArray(i['serviceAreaIds']) ? (i['serviceAreaIds'] as unknown[]).filter((s): s is string => typeof s === 'string') : [],
      isActive: i['isActive'] !== false,
    }];
  });
  return { id, type, title: str(d['title']), subtitle: str(d['subtitle']), config: (d['config'] as Data) ?? {}, items };
}

/** HomeSectionItem.isVisibleAt: inside its window, in its areas (none = everywhere), switched on. */
export function isItemVisible(item: HomeSectionItem, now: Date, areaId: string | null): boolean {
  if (!item.isActive) return false;
  if (item.startAt && now < item.startAt) return false;
  if (item.endAt && now >= item.endAt) return false;
  if (!item.serviceAreaIds.length) return true;
  return areaId !== null && item.serviceAreaIds.includes(areaId);
}

export interface CardPrice {
  pricePaise: number;
  mrpPaise: number | null;
  inStock: boolean;
  sellerName: string | null;
}

/**
 * What a card shows for a variant: the area's top offer, else the variant's
 * own price (unknown stock counts as in stock; placeOrder has the final say).
 */
export function cardPrice(product: Product, variant: ProductVariant, areaId: string | null): CardPrice {
  const best = areaId ? product.areaBest[areaId]?.[variant.id] : undefined;
  if (!best) return { pricePaise: variant.pricePaise, mrpPaise: variant.mrpPaise, inStock: true, sellerName: null };
  return { pricePaise: best.pricePaise, mrpPaise: best.mrpPaise, inStock: best.inStock, sellerName: best.sellerName || null };
}

/** Percent off MRP, rounded down; 0 when there is no discount. */
export function percentOff(p: CardPrice): number {
  if (!p.mrpPaise || p.mrpPaise <= p.pricePaise) return 0;
  return Math.floor(((p.mrpPaise - p.pricePaise) * 100) / p.mrpPaise);
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** 12345 → "₹123.45"; whole rupees drop the decimals ("₹40"). */
export function formatPaise(paise: number): string {
  return inr.format(paise / 100);
}
