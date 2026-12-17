import { safeNext } from './safe-next';

describe('safeNext', () => {
  it('keeps same-site paths', () => {
    expect(safeNext('/checkout')).toBe('/checkout');
    expect(safeNext('/c/dairy?sort=price')).toBe('/c/dairy?sort=price');
  });

  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'checkout'])(
    'falls back to home for %s',
    (raw) => {
      expect(safeNext(raw)).toBe('/');
    },
  );
});
