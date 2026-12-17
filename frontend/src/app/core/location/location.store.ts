import { computed, effect, inject, PLATFORM_ID, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Firestore } from '@angular/fire/firestore';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { AuthStore } from '../auth/auth.store';
import { CatalogService } from '../catalog/catalog.service';
import { ServiceArea } from '../catalog/catalog.models';
import { haversineMeters, isPinCode, nearestServiceableArea } from './geo';
import { AnalyticsService } from '../analytics/analytics.service';
import { LocationMethod } from '../analytics/analytics.events';
import { geocodePin, pinErrorMessage } from './places';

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
    const browser = isPlatformBrowser(inject(PLATFORM_ID));

    const analytics = inject(AnalyticsService);
    let resolvedOnce = false;

    /** Analytics for a resolved choice: first resolution, area switch, or "we don't deliver here". */
    function report(place: ChosenPlace, method: LocationMethod, areas: ServiceArea[], before: { zone: string | null; status: LocationStatus; label: string | null }): void {
      const zone = store.areaId();
      analytics.setZone(zone);
      if (!resolvedOnce) {
        resolvedOnce = true;
        analytics.track({ type: 'location_detected', serviceable: !!zone, method });
      } else if (before.zone !== zone) {
        analytics.track({ type: 'location_changed', oldZoneId: before.zone, newZoneId: zone, serviceable: !!zone });
      }
      if (!zone && (before.status !== 'unserviceable' || before.label !== place.label)) {
        // PIN and town only when the shopper typed a PIN (never their coordinates).
        const pin = place.source === 'pin' ? (place.label.match(/\b\d{6}\b/)?.[0] ?? null) : null;
        const city = pin ? place.label.replace(pin, '').trim() || null : null;
        analytics.track({ type: 'location_unserviceable_shown', pincode: pin, city, nearestZoneId: nearestArea(areas, place.lat, place.lng) });
      }
    }

    async function choose(place: ChosenPlace, method: LocationMethod = place.source): Promise<void> {
      const before = { zone: store.areaId(), status: store.status(), label: store.place()?.label ?? null };
      patchState(store, { place, status: 'resolving', error: null });
      try {
        const areas = await catalog.serviceAreas();
        const area = nearestServiceableArea(areas, place.lat, place.lng);
        patchState(store, { area, status: area ? 'serviceable' : 'unserviceable', pickerOpen: false });
        if (browser) localStorage.setItem(STORAGE_KEY, JSON.stringify(place));
        report(place, method, areas, before);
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
          const place = await geocodePin(pin);
          await choose({ source: 'pin', lat: place.lat, lng: place.lng, label: place.town ? `${place.town} ${pin}` : pin });
        } catch (e) {
          patchState(store, { status: store.place() ? store.status() : 'unset', error: pinErrorMessage(e, pin) });
        }
      },

      /** Restores the visitor's last choice (area re-checked: areas can change). */
      restore(): boolean {
        if (!browser) return false;
        try {
          const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as ChosenPlace | null;
          if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number' && typeof saved.label === 'string') {
            void choose(saved, 'saved');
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

/** The closest active area even when out of its radius (for "nearest_zone_id"). */
function nearestArea(areas: ServiceArea[], lat: number, lng: number): string | null {
  let best: { id: string; d: number } | null = null;
  for (const a of areas) {
    if (!a.isActive || a.centerLat === null || a.centerLng === null) continue;
    const d = haversineMeters(lat, lng, a.centerLat, a.centerLng);
    if (!best || d < best.d) best = { id: a.id, d };
  }
  return best?.id ?? null;
}
