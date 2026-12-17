import { computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import {
  Auth,
  AuthCredential,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from '@angular/fire/auth';
import { doc, Firestore, onSnapshot, serverTimestamp, setDoc, Unsubscribe } from '@angular/fire/firestore';
import { authErrorMessage, toIndianE164 } from './auth-errors';
import { AnalyticsService } from '../analytics/analytics.service';

export interface SessionUser {
  uid: string;
  isAnonymous: boolean;
  email: string | null;
  displayName: string | null;
}

interface AuthState {
  /** null only before Firebase answers, or for a moment after logout. */
  user: SessionUser | null;
  /** Firebase has reported the first auth state. */
  ready: boolean;
  /** users/{uid}.phone of a signed-in account (never for a guest). */
  phone: string | null;
  profileLoaded: boolean;
  busy: boolean;
  error: string | null;
  /** users/{uid}.walletPaise: the spendable wallet balance (0 for a guest). */
  walletPaise: number;
}

const initialState: AuthState = {
  user: null,
  ready: false,
  phone: null,
  profileLoaded: false,
  busy: false,
  error: null,
  walletPaise: 0,
};

function toSessionUser(u: User): SessionUser {
  return { uid: u.uid, isAnonymous: u.isAnonymous, email: u.email, displayName: u.displayName };
}

/**
 * The visitor's session.
 *
 * Browsing needs no login: in the browser a silent anonymous session starts
 * on first visit (the catalog rules list products only for signed-in
 * users). It is never shown as a login. Placing an order needs a real
 * account (placeOrder refuses anonymous tokens with ACCOUNT_REQUIRED), so
 * checkout asks for Google or email + password, then a phone number once.
 */
export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((s) => ({
    isGuest: computed(() => s.user()?.isAnonymous ?? true),
    hasAccount: computed(() => !!s.user() && !s.user()!.isAnonymous),
    /** Signed in, profile read, and no phone yet: checkout must ask for it. */
    needsPhone: computed(() => !!s.user() && !s.user()!.isAnonymous && s.profileLoaded() && !s.phone()),
  })),
  withMethods((store) => {
    const auth = inject(Auth);
    const db = inject(Firestore);
    const analytics = inject(AnalyticsService);

    async function run(task: () => Promise<void>): Promise<boolean> {
      patchState(store, { busy: true, error: null });
      try {
        await task();
        return true;
      } catch (e) {
        patchState(store, { error: authErrorMessage(e) });
        return false;
      } finally {
        patchState(store, { busy: false });
      }
    }

    /** users/{uid}: fill name/email the first time (merge, same as the app). */
    async function saveProfileBasics(u: User, fullName?: string): Promise<void> {
      const name = (fullName ?? u.displayName ?? '').trim();
      await setDoc(
        doc(db, 'users', u.uid),
        {
          ...(name ? { fullName: name.slice(0, 100) } : {}),
          ...(u.email ? { email: u.email } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    /**
     * Log into an existing account. The guest's cart lives in this browser
     * (CartStore), so it survives the uid change and is merged there.
     */
    async function signInOverGuest(signIn: () => Promise<User>): Promise<void> {
      const user = await signIn();
      await saveProfileBasics(user);
    }

    return {
      clearError(): void {
        patchState(store, { error: null });
      },

      /** Google. A guest's first Google login links (same uid, cart kept). */
      loginWithGoogle(): Promise<boolean> {
        return run(async () => {
          const provider = new GoogleAuthProvider();
          const current = auth.currentUser;
          if (!current?.isAnonymous) {
            const result = await signInWithPopup(auth, provider);
            await saveProfileBasics(result.user);
            analytics.track(getAdditionalUserInfo(result)?.isNewUser
              ? { type: 'sign_up', method: 'google', hasPhone: false }
              : { type: 'login', method: 'google' });
            return;
          }
          try {
            const { user } = await linkWithPopup(current, provider);
            await saveProfileBasics(user);
            analytics.track({ type: 'sign_up', method: 'google', hasPhone: false });
          } catch (e) {
            const code = (e as { code?: string }).code;
            if (code !== 'auth/credential-already-in-use') throw e;
            // That Google account already has a Zyppi account: log into it.
            const credential = GoogleAuthProvider.credentialFromError(e as never) as AuthCredential | null;
            if (!credential) throw e;
            await signInOverGuest(async () => (await signInWithCredential(auth, credential)).user);
            analytics.track({ type: 'login', method: 'google' });
          }
        });
      },

      loginWithEmail(email: string, password: string): Promise<boolean> {
        return run(async () => {
          await signInOverGuest(async () => (await signInWithEmailAndPassword(auth, email.trim(), password)).user);
          analytics.track({ type: 'login', method: 'email' });
        });
      },

      /** New account. A guest is upgraded in place (same uid, cart kept). */
      register(fullName: string, email: string, password: string): Promise<boolean> {
        return run(async () => {
          const current = auth.currentUser;
          const credential = EmailAuthProvider.credential(email.trim(), password);
          const user = current?.isAnonymous
            ? (await linkWithCredential(current, credential)).user
            : (await createUserWithEmailAndPassword(auth, email.trim(), password)).user;
          await updateProfile(user, { displayName: fullName.trim() });
          patchState(store, { user: toSessionUser(user) });
          await saveProfileBasics(user, fullName);
          // The phone is asked next, before the first order.
          analytics.track({ type: 'sign_up', method: 'email', hasPhone: false });
        });
      },

      sendPasswordReset(email: string): Promise<boolean> {
        return run(() => sendPasswordResetEmail(auth, email.trim()));
      },

      /**
       * First phone number, written to users/{uid}.phone like the app does
       * (the rules allow it once; changes later go through updateMyPhone).
       */
      savePhone(input: string): Promise<boolean> {
        return run(async () => {
          const user = auth.currentUser;
          if (!user || user.isAnonymous) throw { message: 'ACCOUNT_REQUIRED' };
          const phone = toIndianE164(input);
          if (!phone) throw { message: 'INVALID_PHONE' };
          await setDoc(
            doc(db, 'users', user.uid),
            { phone, ...(user.email ? { email: user.email } : {}), updatedAt: serverTimestamp() },
            { merge: true },
          );
          patchState(store, { phone });
        });
      },

      /** Logs out; a fresh guest session starts right after (see onInit). */
      logout(): Promise<boolean> {
        return run(() => signOut(auth));
      },
    };
  }),
  withHooks((store) => {
    const auth = inject(Auth);
    const db = inject(Firestore);
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    let stopAuth: Unsubscribe | null = null;
    let stopProfile: Unsubscribe | null = null;
    /** "uid:guest|account" whose profile is being watched. */
    let watching: string | null = null;

    function watchProfile(u: User | null): void {
      const who = u ? `${u.uid}:${u.isAnonymous ? 'guest' : 'account'}` : null;
      if (who === watching) return;
      watching = who;
      stopProfile?.();
      stopProfile = null;
      if (!u || u.isAnonymous) {
        patchState(store, { phone: null, profileLoaded: false, walletPaise: 0 });
        return;
      }
      patchState(store, { profileLoaded: false });
      // One document, one listener, replaced on every user change.
      stopProfile = onSnapshot(
        doc(db, 'users', u.uid),
        (snap) => {
          const phone = snap.get('phone');
          const wallet = snap.get('walletPaise');
          patchState(store, {
            phone: typeof phone === 'string' && phone ? phone : null,
            walletPaise: typeof wallet === 'number' && wallet > 0 ? Math.round(wallet) : 0,
            profileLoaded: true,
          });
        },
        () => patchState(store, { profileLoaded: true }),
      );
    }

    return {
      onInit(): void {
        // The server render has no visitor; sessions start in the browser.
        if (!browser) return;
        // onIdTokenChanged, not onAuthStateChanged: linking a guest to an
        // account keeps the uid and fires only token changes. Hourly token
        // refreshes come here too; watchProfile ignores those.
        stopAuth = onIdTokenChanged(auth, (u) => {
          patchState(store, { user: u ? toSessionUser(u) : null, ready: true });
          watchProfile(u);
          if (!u) {
            signInAnonymously(auth).catch((e) => patchState(store, { error: authErrorMessage(e) }));
          }
        });
      },
      onDestroy(): void {
        stopAuth?.();
        stopProfile?.();
      },
    };
  }),
);
