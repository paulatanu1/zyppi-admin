import { AppEnvironment } from './environment.model';

/**
 * Local development against the Firebase emulator suite, under the demo
 * project `demo-zyppi` (the id customer-app/zyppi-APP's own function tests
 * use): a demo- project can't reach any real Google service, so nothing
 * here can touch production. Start the emulators with
 * `firebase emulators:start --project demo-zyppi` and seed them with
 * `npm --prefix functions run seed` (see functions/scripts/seed.ts).
 * The emulators accept any apiKey.
 */
export const environment: AppEnvironment = {
  production: false,
  useEmulators: true,
  firebase: {
    apiKey: 'demo-emulator-key',
    authDomain: 'demo-zyppi.firebaseapp.com',
    projectId: 'demo-zyppi',
    storageBucket: 'demo-zyppi.firebasestorage.app',
    messagingSenderId: '0',
    appId: '1:0:web:emulator',
    measurementId: '',
  },
  functionsRegion: 'asia-south1',
  appCheckSiteKey: '',
};
