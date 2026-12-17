import { getApp } from 'firebase/app';
import type { Functions } from 'firebase/functions';
import { environment } from '../../../environments/environment';

let fns: Promise<{ fns: Functions; call: typeof import('firebase/functions').httpsCallable }> | null = null;

/**
 * Calls a Cloud Function (asia-south1, or the local emulator in dev).
 * The Functions SDK is loaded on the first call, not with the page:
 * browsing never needs it.
 */
export async function callFunction<Req, Res>(name: string, data: Req): Promise<Res> {
  fns ??= import('firebase/functions').then((m) => {
    const f = m.getFunctions(getApp(), environment.functionsRegion);
    if (environment.useEmulators) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
    return { fns: f, call: m.httpsCallable };
  });
  const { fns: f, call } = await fns;
  const res = await call<Req, Res>(f, name)(data);
  return res.data;
}
