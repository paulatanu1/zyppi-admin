import { PrerenderFallback, RenderMode, ServerRoute } from '@angular/ssr';
import { loadSeoSnapshot } from './core/seo/seo-snapshot.server';
import { LEGACY_PATHS } from './legacy/legacy.routes';

/**
 * Static site (Firebase Hosting, no server):
 * - Ported zyppi.in pages and the 404 page are prerendered to HTML.
 * - Store pages render in the browser (index.csr.html via firebase.json
 *   rewrites).
 * - Product and category pages are prerendered from the build-time catalog
 *   snapshot (scripts/catalog-snapshot.mjs); ones added after the build
 *   render in the browser (PrerenderFallback.Client + the rewrites).
 */
export const serverRoutes: ServerRoute[] = [
  ...LEGACY_PATHS.map((path) => ({ path, renderMode: RenderMode.Prerender as const })),
  // Store home: prerendered shell (title, header, skeleton); data loads in the browser.
  { path: '', renderMode: RenderMode.Prerender },
  { path: '404', renderMode: RenderMode.Prerender },
  {
    path: 'p/:id',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: async () => [...loadSeoSnapshot().products.keys()].map((id) => ({ id })),
  },
  {
    path: 'c/:slug',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: async () => loadSeoSnapshot().categories.map((c) => ({ slug: c.id })),
  },
  { path: '**', renderMode: RenderMode.Client },
];
