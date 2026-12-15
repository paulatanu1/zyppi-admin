import { checkoutRedirect } from './checkout.guard';

describe('checkoutRedirect', () => {
  it('sends guests to login, keeping where they were going', () => {
    expect(checkoutRedirect({ hasAccount: false, needsPhone: false }, '/checkout')).toEqual({ path: '/login', next: '/checkout' });
  });

  it('asks a signed-in customer without a phone for one', () => {
    expect(checkoutRedirect({ hasAccount: true, needsPhone: true }, '/checkout')).toEqual({ path: '/add-phone', next: '/checkout' });
  });

  it('lets a signed-in customer with a phone through', () => {
    expect(checkoutRedirect({ hasAccount: true, needsPhone: false }, '/checkout')).toBeNull();
  });
});
