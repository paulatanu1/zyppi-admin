import { computed } from '@angular/core';
import { patchState, signalStoreFeature, withComputed, withMethods, withState } from '@ngrx/signals';

/** Five minutes: the checklist's "Catalog & category queries per serviceZoneId". */
export const DEFAULT_ZONE_CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  at: number;
  value: unknown;
}

export interface ZoneCacheState {
  /** The service area the cached entries belong to (null = none chosen yet). */
  cacheZoneId: string | null;
  cacheEntries: Record<string, CacheEntry>;
}

export interface ZoneCacheOptions {
  ttlMs?: number;
  /** Injectable clock, for tests. */
  now?: () => number;
}

/**
 * Per-zone TTL cache for a SignalStore.
 *
 * Catalog data (prices, stock) differs per service area (product.areaBest),
 * so every entry is scoped to `cacheZoneId`: switching zone drops them all,
 * and entries older than `ttlMs` are treated as missing. Firestore's own
 * IndexedDB cache still sits underneath; this layer saves re-querying and
 * re-mapping within a session.
 */
export function withZoneCache(options: ZoneCacheOptions = {}) {
  const ttl = options.ttlMs ?? DEFAULT_ZONE_CACHE_TTL_MS;
  const now = options.now ?? (() => Date.now());

  return signalStoreFeature(
    withState<ZoneCacheState>({ cacheZoneId: null, cacheEntries: {} }),
    withComputed((store) => ({
      cacheSize: computed(() => Object.keys(store.cacheEntries()).length),
    })),
    withMethods((store) => ({
      /** Set the active zone; a different zone clears every entry. */
      setCacheZone(zoneId: string | null): void {
        if (zoneId === store.cacheZoneId()) return;
        patchState(store, { cacheZoneId: zoneId, cacheEntries: {} });
      },
      /** The cached value, or undefined when missing, stale, or no zone is set. */
      readCache<T>(key: string): T | undefined {
        if (store.cacheZoneId() === null) return undefined;
        const entry = store.cacheEntries()[key];
        if (!entry || now() - entry.at >= ttl) return undefined;
        return entry.value as T;
      },
      writeCache<T>(key: string, value: T): void {
        if (store.cacheZoneId() === null) return;
        patchState(store, {
          cacheEntries: { ...store.cacheEntries(), [key]: { at: now(), value } },
        });
      },
      invalidateCache(key?: string): void {
        if (key === undefined) {
          patchState(store, { cacheEntries: {} });
          return;
        }
        const { [key]: _dropped, ...rest } = store.cacheEntries();
        patchState(store, { cacheEntries: rest });
      },
    })),
  );
}
