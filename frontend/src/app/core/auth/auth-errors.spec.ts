import { authErrorMessage, isValidEmail, toIndianE164 } from './auth-errors';

describe('toIndianE164', () => {
  it.each([
    ['9830012345', '+919830012345'],
    ['98300 12345', '+919830012345'],
    ['+91 98300-12345', '+919830012345'],
    ['09830012345', '+919830012345'],
  ])('normalises %s', (input, out) => {
    expect(toIndianE164(input)).toBe(out);
  });

  it.each(['5830012345', '983001234', '+1 9830012345', 'abcdefghij', ''])('rejects %s', (input) => {
    expect(toIndianE164(input)).toBeNull();
  });
});

describe('isValidEmail', () => {
  it('accepts a normal address and rejects junk', () => {
    expect(isValidEmail(' a@b.in ')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
  });
});

describe('authErrorMessage', () => {
  it('maps Auth codes and callable messages, else a fallback', () => {
    expect(authErrorMessage({ code: 'auth/invalid-credential' })).toBe('Email or password is wrong.');
    expect(authErrorMessage({ code: 'functions/failed-precondition', message: 'ACCOUNT_REQUIRED' })).toBe('Log in to continue.');
    expect(authErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
