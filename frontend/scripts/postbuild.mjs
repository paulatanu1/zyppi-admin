// Firebase Hosting serves /404.html for unknown paths: copy the prerendered 404 page there.
import { copyFileSync, existsSync } from 'node:fs';

const out = 'dist/browser';
const src = `${out}/404/index.html`;
if (!existsSync(src)) {
  console.error(`postbuild: ${src} is missing (is the 404 route still prerendered?)`);
  process.exit(1);
}
copyFileSync(src, `${out}/404.html`);
console.log('postbuild: wrote dist/browser/404.html');
