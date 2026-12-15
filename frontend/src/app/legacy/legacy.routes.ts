import { Routes } from '@angular/router';
import { LegacySiteLayout } from './site/site-layout';

/**
 * zyppi.in pages ported from the Astro site, at the same URLs.
 * Data: nav = header link marked as current, stage = home 3D stage.
 */
export const legacySiteRoutes: Routes = [
  {
    path: '',
    component: LegacySiteLayout,
    children: [
      { path: '', data: { nav: '/', stage: true }, loadComponent: () => import('./site/pages/home.page').then((m) => m.HomePage) },
      { path: 'sell', data: { nav: '/sell' }, loadComponent: () => import('./site/pages/sell.page').then((m) => m.SellPage) },
      { path: 'deliver', data: { nav: '/deliver' }, loadComponent: () => import('./site/pages/deliver.page').then((m) => m.DeliverPage) },
      { path: 'contact', data: { nav: '/contact' }, loadComponent: () => import('./site/pages/contact.page').then((m) => m.ContactPage) },
      { path: 'privacy-policy', loadComponent: () => import('./site/pages/privacy-policy.page').then((m) => m.PrivacyPolicyPage) },
      { path: 'term-condition', loadComponent: () => import('./site/pages/term-condition.page').then((m) => m.TermConditionPage) },
      { path: 'delete-account', loadComponent: () => import('./site/pages/delete-account.page').then((m) => m.DeleteAccountPage) },
      { path: 'partners/seller-app', data: { nav: '/sell' }, loadComponent: () => import('./site/pages/seller-app.page').then((m) => m.SellerAppPage) },
      { path: 'partners/delivery-app', data: { nav: '/deliver' }, loadComponent: () => import('./site/pages/delivery-app.page').then((m) => m.DeliveryAppPage) },
    ],
  },
];

export const easespendRoutes: Routes = [
  { path: 'easespend', loadComponent: () => import('./easespend/pages/easespend-home.page').then((m) => m.EasespendHomePage) },
  { path: 'easespend/privacy-policy', loadComponent: () => import('./easespend/pages/easespend-privacy-policy.page').then((m) => m.EasespendPrivacyPolicyPage) },
];

/** Every legacy path, for the server-route table and tests. */
export const LEGACY_PATHS = [
  '', 'sell', 'deliver', 'contact', 'privacy-policy', 'term-condition', 'delete-account',
  'partners/seller-app', 'partners/delivery-app', 'easespend', 'easespend/privacy-policy',
];
