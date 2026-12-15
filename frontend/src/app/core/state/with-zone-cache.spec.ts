import { TestBed } from '@angular/core/testing';
import { signalStore } from '@ngrx/signals';
import { withZoneCache } from './with-zone-cache';

describe('withZoneCache', () => {
  let clock = 0;
  const TestStore = signalStore(withZoneCache({ ttlMs: 1000, now: () => clock }));

  function create() {
    TestBed.configureTestingModule({ providers: [TestStore] });
    return TestBed.inject(TestStore);
  }

  beforeEach(() => {
    clock = 0;
    TestBed.resetTestingModule();
  });

  it('ignores reads and writes until a zone is set', () => {
    const store = create();
    store.writeCache('cats', [1]);
    expect(store.readCache('cats')).toBeUndefined();
    expect(store.cacheSize()).toBe(0);
  });

  it('returns a fresh entry for the active zone', () => {
    const store = create();
    store.setCacheZone('saltlake');
    store.writeCache('cats', ['fruits']);
    clock = 999;
    expect(store.readCache<string[]>('cats')).toEqual(['fruits']);
  });

  it('treats entries at or past the TTL as missing', () => {
    const store = create();
    store.setCacheZone('saltlake');
    store.writeCache('cats', ['fruits']);
    clock = 1000;
    expect(store.readCache('cats')).toBeUndefined();
  });

  it('clears everything when the zone changes, not when it is set again', () => {
    const store = create();
    store.setCacheZone('saltlake');
    store.writeCache('a', 1);
    store.setCacheZone('saltlake');
    expect(store.cacheSize()).toBe(1);
    store.setCacheZone('newtown');
    expect(store.cacheSize()).toBe(0);
    expect(store.readCache('a')).toBeUndefined();
  });

  it('invalidates one key or all keys', () => {
    const store = create();
    store.setCacheZone('saltlake');
    store.writeCache('a', 1);
    store.writeCache('b', 2);
    store.invalidateCache('a');
    expect(store.readCache('a')).toBeUndefined();
    expect(store.readCache('b')).toBe(2);
    store.invalidateCache();
    expect(store.cacheSize()).toBe(0);
  });
});
