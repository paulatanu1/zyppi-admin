import { RenderMode, ServerRoute } from '@angular/ssr';
import { LEGACY_PATHS } from './legacy/legacy.routes';

/**
 * Static site (Firebase Hosting, no server):
 * - Ported zyppi.in pages and the 404 page are prerendered to HTML.
 * - Store pages render in the browser (index.csr.html via firebase.json
 *   rewrites). Batch 4 prerenders category and product pages from Firestore.
 */
export const serverRoutes: ServerRoute[] = [
  ...LEGACY_PATHS.map((path) => ({ path, renderMode: RenderMode.Prerender as const })),
  // Store home: prerendered shell (title, header, skeleton); data loads in the browser.
  { path: '', renderMode: RenderMode.Prerender },
  { path: '404', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
