# zyppi.in: website and web store

Angular 22 (standalone, zoneless) + Tailwind CSS v4, built as a static site
for Firebase Hosting (site `zyppi-web`, deploy target `website`). It replaced
the Astro site on 2026-12-16.

The pages people already link to (home, legal, sell/deliver, partner apps,
EaseSpend) were ported from the Astro build with the same URLs, text (English
and Bengali), styles and scripts: `src/app/legacy`. New store pages use
Tailwind and the Variant A design. The web store for the Zyppi customer app,
on the same Firebase project (`zippy-app-2024`, Functions in `asia-south1`).
Design: Variant A · Market. Fonts: Sora + Manrope (self-hosted).

- Anyone can browse every page. In the browser a silent anonymous Firebase
  session starts on its own; it is never shown as a login.
- Placing an order needs an account (Google, or email + password), then a
  phone number once (no OTP, same as the app). See `src/app/core/auth`.
- Checkout is cash on delivery or Zyppi Wallet through the existing
  `placeOrder` callable. Online payment is not on the web yet.
- Only the customer app is on Google Play. The seller and delivery apps are
  APK downloads served from `/download/seller` and `/download/delivery`.

## Requirements

- Node 24.15 or newer (`.nvmrc`: `nvm use`). The system Node 24.13 is too old for Angular CLI 22.
- For the local backend: JDK 21 and firebase-tools. Run the emulators from
  `customer-app/zyppi-APP` under the demo project, so nothing can reach
  production: `firebase emulators:start --only auth,firestore,functions,storage --project demo-zyppi`
  (build `functions/` first), then seed them:
  `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199 GCLOUD_PROJECT=demo-zyppi npm --prefix functions run seed`.
  The functions emulator asks for `SELLER_WEB_API_KEY` (no default); any placeholder works locally.

## Commands

| What | Command |
| --- | --- |
| Dev server (emulators) | `npm start` |
| Production build | `npm run build` (writes `dist/browser`, incl. `404.html`) |
| Unit tests | `npm test` |
| Try the build with Hosting rules | `firebase serve --only hosting:website --port 5055` |
| Preview channel | `npm run deploy:preview` |
| Deploy | `npm run deploy` (only `hosting:website`; never touches admin.zyppi.in) |

## Layout

- `src/app/core/firebase`: Firebase providers (IndexedDB cache in the browser, App Check and Analytics when configured).
- `src/app/core/auth`: `AuthStore` (guest session, Google/email login, register, phone), checkout guard.
- `src/app/core/state/with-zone-cache.ts`: SignalStore feature, 5-minute TTL, cleared when the delivery area changes.
- `src/app/layout`: header and footer (Variant A).
- `src/app/app.routes.ts` / `app.routes.server.ts`: routes and render modes. Legacy zyppi.in URLs keep their paths.

## Hosting rules (firebase.json)

- `/download/seller`, `/download/rider` and `/download/delivery` redirect to the latest APK in Storage.
- `/retail-sales-management/**` and `/admin/**` were retired and now redirect to `/`.
- Store pages render in the browser (`index.csr.html` rewrites); unknown paths get `404.html`.

## Still to configure (Firebase console, owner only)

1. Add `zyppi.in` and `www.zyppi.in` to Authentication → Authorized domains.
2. (The Web app `zippy-web` and the Anonymous, Email and Google providers are already set up.)
3. reCAPTCHA Enterprise site key for App Check → `appCheckSiteKey`.
