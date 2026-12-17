import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SeoSnapshot, snapshotFrom } from './seo.models';

let cached: SeoSnapshot | null = null;

/**
 * Server / prerender only: seo-data/catalog.json written by
 * scripts/catalog-snapshot.mjs before the build (empty when it was skipped).
 */
export function loadSeoSnapshot(): SeoSnapshot {
  if (cached) return cached;
  const file = join(process.cwd(), 'seo-data', 'catalog.json');
  cached = snapshotFrom(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
  return cached;
}
