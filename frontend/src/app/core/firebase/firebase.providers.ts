import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { getApp, getApps, initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import { connectFirestoreEmulator, provideFirestore } from '@angular/fire/firestore';
import { connectFunctionsEmulator, getFunctions, provideFunctions } from '@angular/fire/functions';
import { initializeAppCheck, provideAppCheck, ReCaptchaEnterpriseProvider } from '@angular/fire/app-check';
import { getAnalytics, provideAnalytics } from '@angular/fire/analytics';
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
let functionsEmulatorOn = false;

/**
 * Firebase for the web store: same project as the app (zippy-app-2024),
 * Functions in asia-south1.
 *
 * - Firestore keeps an IndexedDB cache in the browser (multi-tab), so repeat
 *   visits re-read catalog docs from disk; the server render uses memory only.
 * - App Check and Analytics start only in the browser, and only when their
 *   key / measurement id is configured.
 */
export function provideZyppiFirebase(): EnvironmentProviders {
  const env = environment;
  const providers: (EnvironmentProviders)[] = [
    provideFirebaseApp(() => (getApps().length ? getApp() : initializeApp(env.firebase))),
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
    provideFunctions(() => {
      const fns = getFunctions(getApp(), env.functionsRegion);
      if (env.useEmulators && !functionsEmulatorOn) {
        connectFunctionsEmulator(fns, '127.0.0.1', 5001);
        functionsEmulatorOn = true;
      }
      return fns;
    }),
  ];

  if (isBrowser && env.appCheckSiteKey) {
    providers.push(
      provideAppCheck(() =>
        initializeAppCheck(getApp(), {
          provider: new ReCaptchaEnterpriseProvider(env.appCheckSiteKey),
          isTokenAutoRefreshEnabled: true,
        }),
      ),
    );
  }
  if (isBrowser && env.firebase.measurementId) {
    providers.push(provideAnalytics(() => getAnalytics()));
  }
  return makeEnvironmentProviders(providers);
}
