import { AppEnvironment } from './environment.model';

/**
 * Production build. Firebase web app "zippy-web" in zippy-app-2024
 * (firebase apps:sdkconfig WEB 1:182229138750:web:7a5543f4598d56db9a806f).
 * This config is public by design: it identifies the project and is shipped
 * to every browser. Access is controlled by Firestore rules and App Check.
 */
export const environment: AppEnvironment = {
  production: true,
  useEmulators: false,
  firebase: {
    apiKey: 'AIzaSyBeeSEObnfOYUwAT67tf1YUkyz8rTPTH_4',
    authDomain: 'zippy-app-2024.firebaseapp.com',
    projectId: 'zippy-app-2024',
    storageBucket: 'zippy-app-2024.firebasestorage.app',
    messagingSenderId: '182229138750',
    appId: '1:182229138750:web:7a5543f4598d56db9a806f',
    measurementId: 'G-GZF8PTXNZD',
  },
  functionsRegion: 'asia-south1',
  /** reCAPTCHA Enterprise site key for App Check (empty = App Check off). */
  appCheckSiteKey: '',
};
