import { Routes } from '@angular/router';
import { requireAccountGuard } from './core/auth/checkout.guard';
import { StoreLayout } from './layout/store-layout';
import { easespendRoutes, legacySiteRoutes } from './legacy/legacy.routes';
import { PlaceholderPage } from './features/placeholder.page';

const B4 = 'Batch 4 (location and catalog)';
const B5 = 'Batch 5 (cart, checkout, orders, wallet)';
const later = (title: string, batch: string) => ({ component: PlaceholderPage, data: { title, batch } });

/**
 * - zyppi.in pages people already link to (home, legal, partners, EaseSpend)
 *   keep their URLs and content: src/app/legacy. Batch 4 replaces the home
 *   page with the store home.
 * - Store pages: browsing is open to everyone; only checkout, orders and
 *   account need a login (requireAccountGuard).
 */
export const routes: Routes = [
  ...legacySiteRoutes,
  ...easespendRoutes,
  {
    path: '',
    component: StoreLayout,
    children: [
      { path: 'c/:slug', ...later('Category', B4) },
      { path: 'p/:id', ...later('Product', B4) },
      { path: 'search', title: 'Search · Zyppi', ...later('Search', B4) },
      { path: 'cart', title: 'Cart · Zyppi', ...later('Cart', B5) },
      { path: 'login', title: 'Log in · Zyppi', loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage) },
      { path: 'register', title: 'Create account · Zyppi', loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage) },
      { path: 'add-phone', title: 'Phone number · Zyppi', loadComponent: () => import('./features/auth/add-phone.page').then((m) => m.AddPhonePage) },
      { path: 'checkout', title: 'Checkout · Zyppi', canActivate: [requireAccountGuard], ...later('Checkout', B5) },
      { path: 'orders', title: 'Orders · Zyppi', canActivate: [requireAccountGuard], ...later('Orders', B5) },
      { path: 'orders/:id', title: 'Order · Zyppi', canActivate: [requireAccountGuard], ...later('Order tracking', B5) },
      { path: 'account', title: 'Account · Zyppi', canActivate: [requireAccountGuard], ...later('Account', B5) },
      { path: '404', title: 'Page not found · Zyppi', loadComponent: () => import('./features/not-found.page').then((m) => m.NotFoundPage) },
      { path: '**', title: 'Page not found · Zyppi', loadComponent: () => import('./features/not-found.page').then((m) => m.NotFoundPage) },
    ],
  },
];
