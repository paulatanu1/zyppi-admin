import { buildEvent } from './analytics.events';

const milk = { id: 'p1', name: 'Milk', variant: '500 ml', pricePaise: 2850, quantity: 2 };

describe('analytics events (tracker sheet)', () => {
  it('tags every event with service_zone_id', () => {
    expect(buildEvent({ type: 'login', method: 'email' }, 'chelyama').params['service_zone_id']).toBe('chelyama');
    expect(buildEvent({ type: 'login', method: 'email' }, null).params['service_zone_id']).toBe('none');
  });

  it('uses GA4 ecommerce params in rupees', () => {
    const add = buildEvent({ type: 'add_to_cart', item: milk }, 'a').params;
    expect(add).toMatchObject({ currency: 'INR', value: 57, price: 28.5, item_id: 'p1', quantity: 2 });
    expect(add['items']).toEqual([{ item_id: 'p1', item_name: 'Milk', item_variant: '500 ml', price: 28.5, quantity: 2 }]);
    const buy = buildEvent({ type: 'purchase', orderId: 'o1', items: [milk], valuePaise: 12500, paymentMethod: 'Cash on delivery' }, 'a').params;
    expect(buy).toMatchObject({ transaction_id: 'o1', value: 125, payment_method: 'Cash on delivery' });
    expect(buildEvent({ type: 'begin_checkout', items: [milk, { ...milk, quantity: 1 }], valuePaise: 9000 }, 'a').params['item_count']).toBe(3);
  });

  it('sends the PIN only when the shopper typed one', () => {
    const p = buildEvent({ type: 'location_unserviceable_shown', pincode: null, city: null, nearestZoneId: 'k' }, null).params;
    expect(p).not.toHaveProperty('detected_pincode');
    expect(p['nearest_zone_id']).toBe('k');
  });

  it('trims search terms like logSearch', () => {
    expect(buildEvent({ type: 'search', term: `  ${'a'.repeat(80)} `, results: 3 }, 'a').params['search_term']).toHaveLength(60);
  });
});
