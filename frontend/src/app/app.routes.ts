import { Routes } from '@angular/router';
import { requireAccountGuard } from './core/auth/checkout.guard';
import { StoreLayout } from './layout/store-layout';
import { easespendRoutes, legacySiteRoutes } from './legacy/legacy.routes';
import { PlaceholderPage } from './features/placeholder.page';

const B5 = 'Batch 5 (cart, checkout, orders, wallet)';
const later = (title: string, batch: string) => ({ component: PlaceholderPage, data: { title, batch } });

/**
 * - zyppi.in pages people already link to (legal, partners, EaseSpend) keep
 *   their URLs and content: src/app/legacy. `/` is the store home.
 * - Store pages: browsing is open to everyone; only checkout, orders and
 *   account need a login (requireAccountGuard).
 */
export const routes: Routes = [
  // Store home first: the legacy layout below also has path '' and would match '/' with no page.
  {
    path: '',
    pathMatch: 'full',
    component: StoreLayout,
    children: [
      { path: '', title: 'Zyppi · Groceries from stores near you', loadComponent: () => import('./features/catalog/home.page').then((m) => m.HomePage) },
    ],
  },
  ...legacySiteRoutes,
  ...easespendRoutes,
  {
    path: '',
    component: StoreLayout,
    children: [
      { path: 'c/:slug', title: 'Shop · Zyppi', loadComponent: () => import('./features/catalog/category.page').then((m) => m.CategoryPage) },
      { path: 'p/:id', title: 'Product · Zyppi', loadComponent: () => import('./features/catalog/product.page').then((m) => m.ProductPage) },
      { path: 'search', title: 'Search · Zyppi', loadComponent: () => import('./features/catalog/search.page').then((m) => m.SearchPage) },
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
