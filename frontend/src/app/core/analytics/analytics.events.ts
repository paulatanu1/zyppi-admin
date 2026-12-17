/**
 * The tracker's 11 GA4 events (Analytics & Checklist sheet), with GA4's
 * standard ecommerce names and params where they exist (items[], value,
 * currency), so GA's ecommerce reports work. Money is sent in rupees.
 * Never put personal data here: no email, phone, address or coordinates.
 */

/** One product line as GA4 wants it. */
export interface ItemInput {
  id: string;
  name: string;
  variant: string;
  pricePaise: number;
  quantity: number;
}

export type LocationMethod = 'saved' | 'address' | 'gps' | 'pin';

export type StoreEvent =
  | { type: 'location_detected'; serviceable: boolean; method: LocationMethod }
  | { type: 'location_unserviceable_shown'; pincode: string | null; city: string | null; nearestZoneId: string | null }
  | { type: 'location_changed'; oldZoneId: string | null; newZoneId: string | null; serviceable: boolean }
  | { type: 'sign_up'; method: 'google' | 'email'; hasPhone: boolean }
  | { type: 'login'; method: 'google' | 'email' }
  | { type: 'search'; term: string; results: number }
  | { type: 'view_item'; item: ItemInput; inStock: boolean }
  | { type: 'add_to_cart'; item: ItemInput }
  | { type: 'begin_checkout'; items: ItemInput[]; valuePaise: number }
  | { type: 'purchase'; orderId: string; items: ItemInput[]; valuePaise: number; paymentMethod: string }
  | { type: 'wallet_viewed'; balancePaise: number };

const rupees = (paise: number) => Math.round(paise) / 100;
const gaItem = (i: ItemInput) => ({ item_id: i.id, item_name: i.name, item_variant: i.variant, price: rupees(i.pricePaise), quantity: i.quantity });

/** The GA4 event name and params for a store event (service_zone_id on all). */
export function buildEvent(e: StoreEvent, zoneId: string | null): { name: string; params: Record<string, unknown> } {
  const zone = { service_zone_id: zoneId ?? 'none' };
  switch (e.type) {
    case 'location_detected':
      return { name: e.type, params: { ...zone, is_serviceable: e.serviceable, method: e.method } };
    case 'location_unserviceable_shown':
      return {
        name: e.type,
        params: { ...zone, ...(e.pincode ? { detected_pincode: e.pincode } : {}), ...(e.city ? { city: e.city } : {}), nearest_zone_id: e.nearestZoneId ?? 'none' },
      };
    case 'location_changed':
      return { name: e.type, params: { ...zone, old_zone_id: e.oldZoneId ?? 'none', new_zone_id: e.newZoneId ?? 'none', is_serviceable: e.serviceable } };
    case 'sign_up':
      return { name: e.type, params: { ...zone, method: e.method, has_phone: e.hasPhone } };
    case 'login':
      return { name: e.type, params: { ...zone, method: e.method } };
    case 'search':
      return { name: e.type, params: { ...zone, search_term: e.term.trim().slice(0, 60), results_count: e.results } };
    case 'view_item':
      return {
        name: e.type,
        params: {
          ...zone,
          currency: 'INR',
          value: rupees(e.item.pricePaise),
          item_id: e.item.id,
          item_name: e.item.name,
          price: rupees(e.item.pricePaise),
          in_stock: e.inStock,
          items: [gaItem(e.item)],
        },
      };
    case 'add_to_cart':
      return {
        name: e.type,
        params: { ...zone, currency: 'INR', value: rupees(e.item.pricePaise * e.item.quantity), item_id: e.item.id, quantity: e.item.quantity, price: rupees(e.item.pricePaise), items: [gaItem(e.item)] },
      };
    case 'begin_checkout':
      return {
        name: e.type,
        params: { ...zone, currency: 'INR', value: rupees(e.valuePaise), item_count: e.items.reduce((n, i) => n + i.quantity, 0), items: e.items.map(gaItem) },
      };
    case 'purchase':
      return {
        name: e.type,
        params: { ...zone, transaction_id: e.orderId, currency: 'INR', value: rupees(e.valuePaise), payment_method: e.paymentMethod, items: e.items.map(gaItem) },
      };
    case 'wallet_viewed':
      return { name: e.type, params: { ...zone, wallet_balance: rupees(e.balancePaise), currency: 'INR' } };
  }
}
