/**
 * Orders, wallet entries, delivery slots and saved addresses as the customer
 * app reads them:
 * - lib/core/order/data/firebase_order_repository_impl.dart (orderFromDoc)
 * - lib/features/wallet/data/wallet_repository.dart (WalletEntry)
 * - lib/core/data/firebase_delivery_slot_repository_impl.dart
 * - lib/features/checkout/application/checkout_errors.dart (friendlyOrderError,
 *   wording from assets/translations/en-UK.json)
 * - functions/src/orders/cancel_order.ts (CUSTOMER_CANCEL_REASONS)
 */
import { formatPaise } from '../catalog/catalog.models';

type Data = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0);
const date = (v: unknown): Date | null =>
  v && typeof v === 'object' && typeof (v as { toDate?: unknown }).toDate === 'function' ? (v as { toDate(): Date }).toDate() : null;

export const COD = 'Cash on delivery';
export const WALLET = 'Wallet';

export type OrderStatus = 'placed' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
const STATUSES: OrderStatus[] = ['placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Order placed',
  packed: 'Packed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** The timeline steps, in order (cancelled is shown on its own). */
export const TIMELINE: OrderStatus[] = ['placed', 'packed', 'out_for_delivery', 'delivered'];

export interface OrderItem {
  productId: string;
  variantId: string;
  name: string;
  unit: string;
  quantity: number;
  pricePaise: number;
  image: string | null;
  sellerName: string | null;
}

export interface Order {
  id: string;
  status: OrderStatus;
  placedAt: Date | null;
  items: OrderItem[];
  itemTotalPaise: number;
  deliveryFeePaise: number;
  handlingFeePaise: number;
  tipPaise: number;
  discountPaise: number;
  totalPaise: number;
  walletPaise: number;
  paymentMethod: string;
  addressLabel: string | null;
  addressText: string | null;
  riderName: string | null;
  riderPhone: string | null;
  etaMinutes: number | null;
  deliveredAt: Date | null;
  refundedPaise: number | null;
}

export function orderFromDoc(id: string, d: Data): Order {
  const items = (Array.isArray(d['items']) ? (d['items'] as Data[]) : []).map((i) => ({
    productId: str(i?.['productId']) ?? '',
    variantId: str(i?.['variantId']) ?? '',
    name: str(i?.['name']) ?? 'Item',
    unit: str(i?.['unit']) ?? '',
    quantity: int(i?.['quantity']),
    pricePaise: int(i?.['pricePaise']),
    image: str(i?.['image']),
    sellerName: str(i?.['sellerName']),
  }));
  const status = STATUSES.includes(d['status'] as OrderStatus) ? (d['status'] as OrderStatus) : 'placed';
  return {
    id,
    status,
    placedAt: date(d['placedAt']),
    items,
    itemTotalPaise: int(d['itemTotalPaise']),
    deliveryFeePaise: int(d['deliveryFeePaise']),
    handlingFeePaise: int(d['handlingFeePaise']),
    tipPaise: int(d['tipPaise']),
    discountPaise: int(d['discountPaise']),
    totalPaise: int(d['totalPaise']),
    walletPaise: int(d['walletPaise']),
    paymentMethod: str(d['paymentMethod']) ?? COD,
    addressLabel: str(d['addressLabel']),
    addressText: str(d['addressText']),
    riderName: str(d['riderName']),
    riderPhone: str(d['riderPhone']),
    etaMinutes: typeof d['etaMinutes'] === 'number' ? d['etaMinutes'] : null,
    deliveredAt: date(d['deliveredAt']),
    refundedPaise: typeof d['refundedPaise'] === 'number' ? Math.round(d['refundedPaise']) : null,
  };
}

/** Still being worked on (the customer can follow it live). */
export const isOpen = (o: Pick<Order, 'status'>): boolean => o.status !== 'delivered' && o.status !== 'cancelled';

/** The 5 reasons cancelMyOrder accepts, with the app's wording. */
export const CANCEL_REASONS: { id: string; label: string }[] = [
  { id: 'changed_mind', label: 'I changed my mind' },
  { id: 'ordered_by_mistake', label: 'I ordered by mistake' },
  { id: 'delivery_too_slow', label: 'Delivery is taking too long' },
  { id: 'wrong_address', label: 'Wrong delivery address' },
  { id: 'other', label: 'Something else' },
];

/** The app shows one message for all three (cancelTooLate). */
const CANCEL_TOO_LATE = 'Your order is already packed and can\'t be cancelled now. Contact support for help.';
const CANCEL_PROBLEMS: Record<string, string> = {
  TOO_LATE_TO_CANCEL: CANCEL_TOO_LATE,
  SHOP_PACKED: CANCEL_TOO_LATE,
  ALREADY_CANCELLED: 'This order is already cancelled.',
};

export interface WalletEntry {
  id: string;
  type: string;
  amountPaise: number;
  reason: string;
  orderId: string | null;
  status: string | null;
  at: Date | null;
}

export function walletEntryFromDoc(id: string, d: Data): WalletEntry {
  return {
    id,
    type: str(d['type']) ?? '',
    amountPaise: int(d['amountPaise']),
    reason: str(d['reason']) ?? '',
    orderId: str(d['orderId']),
    status: str(d['status']),
    at: date(d['at']),
  };
}

export interface DeliverySlot {
  id: string;
  label: string;
  etaMinutes: number;
  isExpress: boolean;
}

export function slotFromDoc(id: string, d: Data): DeliverySlot | null {
  const label = str(d['label']);
  if (!label || typeof d['etaMinutes'] !== 'number') return null;
  return { id, label, etaMinutes: d['etaMinutes'], isExpress: d['isExpress'] === true };
}

/** users/{uid}/addresses: only the fields the rules allow. */
export interface Address {
  id: string;
  label: string;
  line1: string;
  area: string;
  city: string;
  state: string;
  postalCode: string;
  landmark: string | null;
  lat: number;
  lng: number;
  serviceAreaId: string | null;
  isDefault: boolean;
}

export type AddressInput = Omit<Address, 'id'>;

export function addressFromDoc(id: string, d: Data): Address | null {
  if (typeof d['lat'] !== 'number' || typeof d['lng'] !== 'number') return null;
  return {
    id,
    label: str(d['label']) ?? 'Home',
    line1: str(d['line1']) ?? '',
    area: str(d['area']) ?? '',
    city: str(d['city']) ?? '',
    state: str(d['state']) ?? '',
    postalCode: str(d['postalCode']) ?? '',
    landmark: str(d['landmark']),
    lat: d['lat'],
    lng: d['lng'],
    serviceAreaId: str(d['serviceAreaId']),
    isDefault: d['isDefault'] === true,
  };
}

/** One line, as placeOrder writes addressText. */
export const addressLine = (a: Pick<Address, 'line1' | 'area' | 'city' | 'postalCode'>): string =>
  [a.line1, a.area, a.city, a.postalCode].filter(Boolean).join(', ');

/** The message (HttpsError) or code of anything a callable threw. */
function messageOf(error: unknown): string {
  if (error && typeof error === 'object') {
    const m = (error as { message?: unknown }).message;
    if (typeof m === 'string') return m;
  }
  return '';
}

/** placeOrder refused because the total moved: the cart reloads its prices. */
export const isPriceChanged = (error: unknown): boolean => messageOf(error) === 'PRICE_CHANGED';

/** friendlyOrderError: a placeOrder refusal in the app's words. */
export function orderErrorMessage(error: unknown): string {
  const m = messageOf(error);
  const exact: Record<string, string> = {
    PRICE_CHANGED: 'Some prices changed since you opened your cart. We’ve updated your bill — please check it and place the order again.',
    TOO_MANY_OPEN_ORDERS: 'You already have orders on the way. To pay cash on delivery again, wait until one is delivered, or pay another way.',
    COD_UNAVAILABLE: 'Cash on delivery is turned off for your account for now because recent deliveries couldn\'t be completed. Please choose another payment method.',
    ACCOUNT_REQUIRED: 'Log in to place an order.',
  };
  if (exact[m]) return exact[m];
  let g: RegExpMatchArray | null;
  if ((g = m.match(/Insufficient stock for (.+)/))) return `${g[1]} is out of stock. Reduce the quantity or remove it.`;
  if ((g = m.match(/Product unavailable: (.+)/))) return `${g[1]} is no longer available. Please remove it from your cart.`;
  if ((g = m.match(/MAX_PER_ITEM:(\d+):(.+)/))) return `You can order up to ${g[1]} of ${g[2]}. Please reduce it in your cart.`;
  if ((g = m.match(/MAX_UNITS_PER_ORDER:(\d+)/))) return `Order limit reached: up to ${g[1]} items per order.`;
  if ((g = m.match(/MIN_ORDER_NOT_MET:(\d+)/))) return `Minimum order is ${formatPaise(Number(g[1]))}. Add a little more to your cart.`;
  if ((g = m.match(/TOO_MANY_SELLERS:(\d+)/))) return `Your basket has items from more than ${g[1]} sellers. Remove some, or pick the same seller for them.`;
  if (m.includes('Delivery slot')) return 'That delivery time is no longer available. Pick another.';
  if (m.includes('not serviceable') || m.includes('do not deliver')) return 'We don\'t deliver to this address yet. Choose another address.';
  if (m.includes('Cart is empty')) return 'Your cart is empty.';
  if (m.includes('RATE_LIMITED')) return 'Too many tries. Wait a minute and try again.';
  if (m.includes('WALLET_BALANCE_CHANGED')) return 'Your wallet balance just changed. Check the new amount and try again.';
  if (m.includes('WALLET_COVERS_ORDER')) return 'Your wallet now covers this order. Place it again.';
  if (m.includes('STORES_CLOSED')) return 'Stores in your area are closed right now. Please order during opening hours.';
  if (m.includes('ACCOUNT_BLOCKED')) return 'Your account can\'t place orders. Please contact support.';
  if (m.includes('PHONE_REQUIRED')) return 'Add your mobile number to place an order.';
  if (m.includes('Ordering is paused')) return 'Ordering is paused in your area right now.';
  if (m.includes('payment method is unavailable')) return 'This payment method is unavailable right now. Please choose another.';
  if (m.includes('taking a short break')) return 'Zyppi is taking a short break for maintenance. Please try again soon.';
  return 'Couldn\'t place your order. Please try again.';
}

export function cancelErrorMessage(error: unknown): string {
  const m = messageOf(error);
  return CANCEL_PROBLEMS[m] ?? (m.includes('RATE_LIMITED') ? 'Too many tries. Wait a minute and try again.' : 'Couldn\'t cancel the order. Please try again.');
}
