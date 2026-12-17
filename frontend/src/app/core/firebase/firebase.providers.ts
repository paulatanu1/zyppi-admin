import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { getApp, getApps, initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { connectFirestoreEmulator, provideFirestore } from '@angular/fire/firestore';
import {
  Firestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { environment } from '../../../environments/environment';

const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

/*
 * The server render reuses one Firebase app for every request, and the
 * factories below run once per request: initialise and connect each
 * service only once per process.
 */
let db: Firestore | undefined;
let authEmulatorOn = false;
let appCheckStarted = false;

/**
 * Firebase for the web store: same project as the app (zippy-app-2024),
 * Functions in asia-south1 (loaded on first use: core/firebase/callable.ts).
 *
 * - Firestore keeps an IndexedDB cache in the browser (multi-tab), so repeat
 *   visits re-read catalog docs from disk; the server render uses memory only.
 * - App Check starts only in the browser, and only when its key is set
 *   (loaded on demand; requests made in the first moment carry no token, so
 *   check before turning on enforcement).
 *   Analytics is gtag.js, loaded after the first paint (AnalyticsService).
 */
export function provideZyppiFirebase(): EnvironmentProviders {
  const env = environment;
  const providers: (EnvironmentProviders)[] = [
    provideFirebaseApp(() => {
      const app = getApps().length ? getApp() : initializeApp(env.firebase);
      // App Check (reCAPTCHA Enterprise) only once a site key is configured;
      // its code is fetched then, not shipped with every page.
      if (isBrowser && env.appCheckSiteKey && !appCheckStarted) {
        appCheckStarted = true;
        void import('firebase/app-check').then((m) =>
          m.initializeAppCheck(app, { provider: new m.ReCaptchaEnterpriseProvider(env.appCheckSiteKey), isTokenAutoRefreshEnabled: true }),
        );
      }
      return app;
    }),
    provideAuth(() => {
      const auth = getAuth();
      if (env.useEmulators && !authEmulatorOn) {
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        authEmulatorOn = true;
      }
      return auth;
    }),
    provideFirestore(() => {
      if (!db) {
        db = initializeFirestore(getApp(), {
          localCache: isBrowser
            ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
            : memoryLocalCache(),
        });
        if (env.useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080);
      }
      return db;
    }),
  ];

  return makeEnvironmentProviders(providers);
}
