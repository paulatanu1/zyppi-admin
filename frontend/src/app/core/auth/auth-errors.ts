/** Short, customer-facing text for Firebase Auth / callable error codes. */
const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'No account with this email. Create one instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/email-already-in-use': 'An account with this email already exists. Log in instead.',
  'auth/weak-password': 'Use at least 8 characters for the password.',
  'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
  'auth/network-request-failed': 'No internet connection. Check it and try again.',
  'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
  INVALID_PHONE: 'Enter a valid 10-digit Indian mobile number.',
  ACCOUNT_REQUIRED: 'Log in to continue.',
};

const FALLBACK = 'Something went wrong. Please try again.';

/** Reads `code` (Auth) or `message` (callable HttpsError) from any thrown value. */
export function authErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; message?: unknown };
    if (typeof e.code === 'string' && MESSAGES[e.code]) return MESSAGES[e.code];
    if (typeof e.message === 'string' && MESSAGES[e.message]) return MESSAGES[e.message];
  }
  return FALLBACK;
}

/**
 * `+91XXXXXXXXXX` (the form saved on users/{uid}.phone) for a valid Indian
 * mobile, else null. Same rules as the app's toIndianE164
 * (lib/core/utils/phone.dart): spaces/dashes and a leading +91 or 0 allowed.
 */
export function toIndianE164(input: string): string | null {
  let digits = input.replace(/[\s-]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** Same check as the app: something@something.tld. */
export function isValidEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim());
}

/** The app asks for 8 (Firebase's own minimum is 6). */
export const MIN_PASSWORD_LENGTH = 8;
