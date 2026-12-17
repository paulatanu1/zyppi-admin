import { signal } from '@angular/core';

export type LoadStatus = 'loading' | 'ready' | 'error';

/** Status + retry for a page's async load (loading skeleton, error with retry, data). */
export function loadState(run: () => Promise<void>) {
  const status = signal<LoadStatus>('loading');
  const go = async () => {
    status.set('loading');
    try {
      await run();
      status.set('ready');
    } catch (e) {
      console.error(e);
      status.set('error');
    }
  };
  /** Data came from the build-time snapshot (server) or TransferState (browser). */
  const markReady = () => status.set('ready');
  return { status: status.asReadonly(), reload: go, markReady };
}
