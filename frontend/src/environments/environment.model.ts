export interface AppEnvironment {
  production: boolean;
  /** Connect Auth, Firestore and Functions to the local emulators. */
  useEmulators: boolean;
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
    measurementId: string;
  };
  functionsRegion: string;
  appCheckSiteKey: string;
}
