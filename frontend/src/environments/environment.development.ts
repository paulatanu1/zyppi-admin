import { AppEnvironment } from './environment.model';

/**
 * Local development against the Firebase emulator suite started from
 * customer-app/zyppi-APP (`firebase emulators:start`, single project
 * zippy-app-2024). The emulators accept any apiKey.
 */
export const environment: AppEnvironment = {
  production: false,
  useEmulators: true,
  firebase: {
    apiKey: 'demo-emulator-key',
    authDomain: 'zippy-app-2024.firebaseapp.com',
    projectId: 'zippy-app-2024',
    storageBucket: 'zippy-app-2024.appspot.com',
    messagingSenderId: '0',
    appId: '1:0:web:emulator',
    measurementId: '',
  },
  functionsRegion: 'asia-south1',
  appCheckSiteKey: '',
};
