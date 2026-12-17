// After `ng build`:
// - Firebase Hosting serves /404.html for unknown paths: copy the prerendered 404 page there.
// - sitemap.xml from Angular's own list of prerendered pages (store home,
//   ported pages, and the product / category pages built from the catalog
//   snapshot). Account pages are never prerendered, so never listed.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://zyppi.in';
const out = 'dist/browser';
const src = `${out}/404/index.html`;
if (!existsSync(src)) {
  console.error(`postbuild: ${src} is missing (is the 404 route still prerendered?)`);
  process.exit(1);
}
copyFileSync(src, `${out}/404.html`);
console.log('postbuild: wrote dist/browser/404.html');

const routes = Object.keys(JSON.parse(readFileSync('dist/prerendered-routes.json', 'utf8')).routes ?? {});
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const urls = routes.filter((r) => r !== '/404').sort().map((r) => `  <url><loc>${esc(SITE + (r === '/' ? '/' : `${r}/`))}</loc></url>`); // Hosting 301s /x to /x/
writeFileSync(
  `${out}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
);
console.log(`postbuild: wrote dist/browser/sitemap.xml (${urls.length} pages)`);
