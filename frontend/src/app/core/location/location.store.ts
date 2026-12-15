import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Firestore } from '@angular/fire/firestore';
import { Functions } from '@angular/fire/functions';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { AuthStore } from '../auth/auth.store';
import { CatalogService } from '../catalog/catalog.service';
import { ServiceArea } from '../catalog/catalog.models';
import { isPinCode, nearestServiceableArea } from './geo';

export type PlaceSource = 'address' | 'gps' | 'pin';

/** Where the visitor shops: a point, how it was chosen, and a label to show. */
export interface ChosenPlace {
  source: PlaceSource;
  lat: number;
  lng: number;
  label: string;
}

export type LocationStatus = 'unset' | 'resolving' | 'serviceable' | 'unserviceable' | 'error';

interface LocationState {
  place: ChosenPlace | null;
  area: ServiceArea | null;
  status: LocationStatus;
  error: string | null;
  /** The location sheet is open. */
  pickerOpen: boolean;
}

const STORAGE_KEY = 'zyppi-location';

/**
 * Location → service area, the app's rule (nearest active area whose radius
 * covers the point). Order: the visitor's stored choice → the account's
 * default saved address → ask. Browser location is asked only on a tap.
 * Browsing never blocks: outside every area, prices fall back to the
 * variant price and a banner explains.
 */
export const LocationStore = signalStore(
  { providedIn: 'root' },
  withState<LocationState>({ place: null, area: null, status: 'unset', error: null, pickerOpen: false }),
  withComputed(({ area, status }) => ({
    areaId: computed(() => area()?.id ?? null),
    serviceable: computed(() => status() === 'serviceable'),
  })),
  withMethods((store) => {
    const catalog = inject(CatalogService);
    const fns = inject(Functions);
    const browser = isPlatformBrowser(inject(PLATFORM_ID));

    async function choose(place: ChosenPlace): Promise<void> {
      patchState(store, { place, status: 'resolving', error: null });
      try {
        const area = nearestServiceableArea(await catalog.serviceAreas(), place.lat, place.lng);
        patchState(store, { area, status: area ? 'serviceable' : 'unserviceable', pickerOpen: false });
        if (browser) localStorage.setItem(STORAGE_KEY, JSON.stringify(place));
      } catch {
        patchState(store, { status: 'error', error: 'Could not check delivery areas. Please try again.' });
      }
    }

    return {
      choose,
      openPicker(): void {
        patchState(store, { pickerOpen: true, error: null });
      },
      closePicker(): void {
        patchState(store, { pickerOpen: false });
      },

      /** Browser location, only after the visitor taps "Use my location". */
      useBrowserLocation(): Promise<void> {
        if (!browser || !navigator.geolocation) {
          patchState(store, { error: 'This browser cannot share your location. Enter your PIN code instead.' });
          return Promise.resolve();
        }
        patchState(store, { status: 'resolving', error: null });
        return new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => void choose({ source: 'gps', lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Current location' }).then(resolve),
            (err) => {
              patchState(store, {
                status: store.place() ? store.status() : 'unset',
                error: err.code === err.PERMISSION_DENIED
                  ? 'Location is blocked for this site. Enter your PIN code instead.'
                  : 'Could not get your location. Enter your PIN code instead.',
              });
              resolve();
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
          );
        });
      },

      /** PIN code → a point through placesProxy (autocomplete, then details). */
      async usePin(raw: string): Promise<void> {
        const pin = raw.trim();
        if (!isPinCode(pin)) {
          patchState(store, { error: 'Enter a 6-digit PIN code.' });
          return;
        }
        patchState(store, { status: 'resolving', error: null });
        try {
          await catalog.session();
          const places = httpsCallable<unknown, PlacesResponse>(fns, 'placesProxy');
          const auto = (await places({ action: 'autocomplete', input: `${pin}, India` })).data;
          if (auto.status === 'ERROR') throw new Error('places-down');
          const first = auto.predictions?.[0];
          if (auto.status !== 'OK' || !first?.placeId) throw new Error('no-match');
          const details = (await places({ action: 'details', placeId: first.placeId })).data;
          const loc = details.result?.geometry?.location;
          if (details.status !== 'OK' || typeof loc?.lat !== 'number' || typeof loc?.lng !== 'number') throw new Error('no-match');
          const town = details.result?.addressComponents?.find((c) => c.types?.includes('locality'))?.longName;
          await choose({ source: 'pin', lat: loc.lat, lng: loc.lng, label: town ? `${town} ${pin}` : pin });
        } catch (e) {
          console.warn('PIN lookup failed', e);
          // placesProxy answers status ERROR when Places is off or failing (the app then uses the phone's geocoder).
          const down = e instanceof Error && e.message === 'places-down';
          patchState(store, {
            status: store.place() ? store.status() : 'unset',
            error: down
              ? 'PIN search is not available right now. Tap “Use my location” instead.'
              : `We couldn't find PIN code ${pin}. Check it, or use your location.`,
          });
        }
      },

      /** Restores the visitor's last choice (area re-checked: areas can change). */
      restore(): boolean {
        if (!browser) return false;
        try {
          const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as ChosenPlace | null;
          if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number' && typeof saved.label === 'string') {
            void choose(saved);
            return true;
          }
        } catch {
          /* private mode or bad JSON: ask again */
        }
        return false;
      },
    };
  }),
  withHooks({
    onInit(store) {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
      if (store.restore()) return;
      // No stored choice: an account's default saved address, once its profile is known.
      const auth = inject(AuthStore);
      const db = inject(Firestore);
      let tried = false;
      effect(() => {
        const user = auth.user();
        if (tried || !auth.ready() || !user || user.isAnonymous) return;
        tried = true;
        untracked(async () => {
          if (store.place()) return;
          const snap = await getDocs(
            query(collection(db, 'users', user.uid, 'addresses'), where('isDefault', '==', true), limit(1)),
          ).catch(() => null);
          const a = snap?.docs[0]?.data();
          if (a && typeof a['lat'] === 'number' && typeof a['lng'] === 'number' && !store.place()) {
            await store.choose({ source: 'address', lat: a['lat'], lng: a['lng'], label: String(a['label'] ?? a['area'] ?? 'Saved address') });
          }
        });
      });
    },
  }),
);

interface PlacesResponse {
  status: 'OK' | 'ZERO_RESULTS' | 'ERROR';
  predictions?: { placeId?: string; description?: string }[];
  result?: {
    geometry?: { location?: { lat?: number; lng?: number } };
    addressComponents?: { longName?: string; types?: string[] }[];
  };
}
