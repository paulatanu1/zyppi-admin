import { Route } from '@angular/router';
import { RenderMode } from '@angular/ssr';
import { routes } from './app.routes';
import { serverRoutes } from './app.routes.server';
import { LEGACY_PATHS } from './legacy/legacy.routes';
import { LEGACY_META } from './legacy/legacy-meta';

/** All route paths, children joined to their parent ('' parents add nothing). */
function flatten(list: Route[], base = ''): Route[] {
  return list.flatMap((r) => {
    const path = [base, r.path ?? ''].filter(Boolean).join('/');
    return [{ ...r, path }, ...flatten(r.children ?? [], path)];
  });
}
const all = flatten(routes);

describe('routes', () => {
  // People already share these zyppi.in links (Play Console links privacy-policy and delete-account).
  it.each(LEGACY_PATHS)('keeps /%s and prerenders it', (path) => {
    expect(all.some((r) => r.path === path && (r.loadComponent || r.component))).toBe(true);
    expect(serverRoutes.find((s) => s.path === path)?.renderMode).toBe(RenderMode.Prerender);
  });

  it('has page metadata for every ported page', () => {
    expect(Object.keys(LEGACY_META).sort()).toEqual(
      ['contact', 'delete-account', 'deliver', 'delivery-app', 'easespend-home', 'easespend-privacy-policy',
        'privacy-policy', 'sell', 'seller-app', 'term-condition'],
    );
  });

  it('guards only account pages, never browsing', () => {
    const guarded = all.filter((r) => r.canActivate?.length).map((r) => r.path);
    expect(guarded.sort()).toEqual(['account', 'checkout', 'orders', 'orders/:id']);
  });

  it('drops the retired sections', () => {
    expect(all.some((r) => r.path?.startsWith('admin') || r.path?.startsWith('retail-sales-management'))).toBe(false);
  });

  it('serves the store home at /', () => {
    // The first route must claim '/', before the legacy layout (also path '').
    const first = routes[0];
    expect(first.path).toBe('');
    expect(first.pathMatch).toBe('full');
    expect(first.children?.[0].loadComponent).toBeDefined();
    expect(serverRoutes.find((s) => s.path === '')?.renderMode).toBe(RenderMode.Prerender);
  });

  it('prerenders the 404 page (copied to /404.html after the build)', () => {
    expect(serverRoutes.find((s) => s.path === '404')?.renderMode).toBe(RenderMode.Prerender);
  });
});
