// Before `ng build`: a read-only snapshot of the live catalog, so the build
// can prerender product and category pages (Google, WhatsApp/Facebook link
// previews) and write sitemap.xml.
//
// Firestore lets only signed-in users list products, so this reads with the
// gcloud login of whoever runs the build (`gcloud auth login`), over the
// Firestore REST API. Nothing is written to Firestore. Without a login, or
// with ZYPPI_SKIP_SNAPSHOT=1, it writes an empty snapshot and the build
// still succeeds (store pages then render only in the browser).
//
// Output: seo-data/catalog.json (git-ignored), raw document fields so the
// app's own parsers (catalog.models.ts) read them.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const PROJECT = 'zippy-app-2024';
const OUT_DIR = 'seo-data';
const OUT = `${OUT_DIR}/catalog.json`;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
/** Far above today's catalog (124 active products); paged reads beyond this aren't needed yet. */
const MAX_PRODUCTS = 2000;

function write(snapshot) {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT, JSON.stringify(snapshot));
}

function token() {
  try {
    return execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** Firestore REST typed value → plain JSON. */
function plain(v) {
  if (v == null) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(plain);
  if ('mapValue' in v) return fields(v.mapValue.fields ?? {});
  return null;
}
const fields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, plain(v)]));

async function runQuery(auth, structuredQuery) {
  const res = await fetch(`${BASE}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth}`, 'x-goog-user-project': PROJECT, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
  });
  if (!res.ok) throw new Error(`Firestore ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).filter((r) => r.document).map((r) => ({ id: r.document.name.split('/').pop(), data: fields(r.document.fields ?? {}) }));
}

const select = (...names) => ({ fields: names.map((fieldPath) => ({ fieldPath })) });

async function main() {
  if (process.env.ZYPPI_SKIP_SNAPSHOT === '1') {
    write({ generatedAt: null, skipped: 'ZYPPI_SKIP_SNAPSHOT', products: [], categories: [] });
    console.log('catalog-snapshot: skipped (ZYPPI_SKIP_SNAPSHOT=1)');
    return;
  }
  const auth = token();
  if (!auth) {
    write({ generatedAt: null, skipped: 'no gcloud login', products: [], categories: [] });
    console.warn('catalog-snapshot: no gcloud login, so product/category pages will not be prerendered (run `gcloud auth login`).');
    return;
  }
  try {
    const [products, categories] = await Promise.all([
      runQuery(auth, {
        from: [{ collectionId: 'products' }],
        select: select('name', 'imageUrl', 'description', 'categoryId', 'subcategoryId', 'variants', 'isActive'),
        where: { fieldFilter: { field: { fieldPath: 'isActive' }, op: 'EQUAL', value: { booleanValue: true } } },
        limit: MAX_PRODUCTS,
      }),
      runQuery(auth, { from: [{ collectionId: 'categories' }], select: select('name', 'imageUrl', 'colorHex', 'parentId', 'sortOrder') }),
    ]);
    write({ generatedAt: new Date().toISOString(), products, categories });
    console.log(`catalog-snapshot: ${products.length} products, ${categories.length} categories`);
  } catch (e) {
    write({ generatedAt: null, skipped: String(e.message ?? e), products: [], categories: [] });
    console.warn(`catalog-snapshot: read failed (${e.message ?? e}); store pages will not be prerendered.`);
  }
}

await main();
