import { addressFromDoc, addressLine, cancelErrorMessage, isPriceChanged, orderErrorMessage, orderFromDoc, slotFromDoc } from './order.models';

const err = (message: string) => ({ code: 'functions/failed-precondition', message });

describe('order models (ported from the app)', () => {
  it('parses an order like orderFromDoc, unknown status → placed', () => {
    const o = orderFromDoc('o1', {
      status: 'out_for_delivery',
      items: [{ productId: 'p', variantId: 'v', name: 'Milk', unit: '500 ml', quantity: 2, pricePaise: 2800 }],
      itemTotalPaise: 5600, deliveryFeePaise: 1000, handlingFeePaise: 700, tipPaise: 0, discountPaise: 0, totalPaise: 7300,
      walletPaise: 300, paymentMethod: 'Cash on delivery', riderName: 'Ravi', etaMinutes: 9,
    });
    expect(o).toMatchObject({ status: 'out_for_delivery', totalPaise: 7300, walletPaise: 300, riderName: 'Ravi', etaMinutes: 9 });
    expect(o.items[0]).toMatchObject({ name: 'Milk', quantity: 2, image: null });
    expect(orderFromDoc('o2', { status: 'weird' }).status).toBe('placed');
  });

  it('words placeOrder refusals as the app does', () => {
    expect(isPriceChanged(err('PRICE_CHANGED'))).toBe(true);
    expect(orderErrorMessage(err('MIN_ORDER_NOT_MET:1000'))).toBe('Minimum order is ₹10. Add a little more to your cart.');
    expect(orderErrorMessage(err('Insufficient stock for Toned milk'))).toBe('Toned milk is out of stock. Reduce the quantity or remove it.');
    expect(orderErrorMessage(err('MAX_PER_ITEM:5:Bread'))).toBe('You can order up to 5 of Bread. Please reduce it in your cart.');
    expect(orderErrorMessage(err('Address not found or not serviceable'))).toContain('don\'t deliver to this address');
    expect(orderErrorMessage(err('STORES_CLOSED'))).toContain('closed right now');
    expect(orderErrorMessage(err('COD_UNAVAILABLE'))).toContain('Cash on delivery is turned off');
    expect(orderErrorMessage(new Error('boom'))).toBe('Couldn\'t place your order. Please try again.');
  });

  it('words cancel refusals', () => {
    expect(cancelErrorMessage(err('SHOP_PACKED'))).toContain('already packed');
    expect(cancelErrorMessage(err('x'))).toBe('Couldn\'t cancel the order. Please try again.');
  });

  it('reads slots and addresses, skipping broken ones', () => {
    expect(slotFromDoc('s', { label: 'In 12 minutes', etaMinutes: 12, isExpress: true })).toEqual({ id: 's', label: 'In 12 minutes', etaMinutes: 12, isExpress: true });
    expect(slotFromDoc('s', { label: 'x' })).toBeNull();
    expect(addressFromDoc('a', { label: 'Home' })).toBeNull();
    const a = addressFromDoc('a', { label: 'Home', line1: '12 MG Rd', city: 'Chelyama', postalCode: '723146', lat: 23.6, lng: 86.5 })!;
    expect(addressLine(a)).toBe('12 MG Rd, Chelyama, 723146');
  });
});
