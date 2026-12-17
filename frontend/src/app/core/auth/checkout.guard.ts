import { computed, inject, Injector, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { filter, map, take } from 'rxjs';
import { AuthStore } from './auth.store';

/** Where a visitor must go before `target`, or null when they may continue. */
export function checkoutRedirect(
  s: { hasAccount: boolean; needsPhone: boolean },
  target: string,
): { path: string; next: string } | null {
  if (!s.hasAccount) return { path: '/login', next: target };
  if (s.needsPhone) return { path: '/add-phone', next: target };
  return null;
}

/**
 * Checkout (and other account pages) need a real account and, for ordering,
 * a phone number. Browsing never hits this guard. Waits until Firebase has
 * reported the session and, for accounts, the profile has loaded.
 */
export const requireAccountGuard: CanActivateFn = (_route, state) => {
  const store = inject(AuthStore);
  const router = inject(Router);
  // Rendered in the browser only (these routes are client-rendered).
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return true;

  const settled = computed(() => store.ready() && (!store.hasAccount() || store.profileLoaded()));
  return toObservable(settled, { injector: inject(Injector) }).pipe(
    filter(Boolean),
    take(1),
    map((): boolean | UrlTree => {
      const go = checkoutRedirect({ hasAccount: store.hasAccount(), needsPhone: store.needsPhone() }, state.url);
      return go ? router.createUrlTree([go.path], { queryParams: { next: go.next } }) : true;
    }),
  );
};
