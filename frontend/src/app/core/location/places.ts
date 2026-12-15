import { Functions } from '@angular/fire/functions';
import { httpsCallable } from 'firebase/functions';

/** A PIN code resolved to a point, with the address parts Places knows. */
export interface PinPlace {
  lat: number;
  lng: number;
  town: string | null;
  area: string | null;
  state: string | null;
}

interface PlacesResponse {
  status: 'OK' | 'ZERO_RESULTS' | 'ERROR';
  predictions?: { placeId?: string }[];
  result?: {
    geometry?: { location?: { lat?: number; lng?: number } };
    addressComponents?: { longName?: string; types?: string[] }[];
  };
}

/**
 * PIN → point through the placesProxy callable (autocomplete, then details),
 * the same function the app uses. Throws Error('places-down') when Places is
 * off or failing (status ERROR), Error('no-match') when the PIN isn't found.
 * Needs a session; the guest session is enough.
 */
export async function geocodePin(fns: Functions, pin: string): Promise<PinPlace> {
  const places = httpsCallable<unknown, PlacesResponse>(fns, 'placesProxy');
  const auto = (await places({ action: 'autocomplete', input: `${pin}, India` })).data;
  if (auto.status === 'ERROR') throw new Error('places-down');
  const first = auto.predictions?.[0];
  if (auto.status !== 'OK' || !first?.placeId) throw new Error('no-match');
  const details = (await places({ action: 'details', placeId: first.placeId })).data;
  if (details.status === 'ERROR') throw new Error('places-down');
  const loc = details.result?.geometry?.location;
  if (details.status !== 'OK' || typeof loc?.lat !== 'number' || typeof loc?.lng !== 'number') throw new Error('no-match');
  const part = (type: string) => details.result?.addressComponents?.find((c) => c.types?.includes(type))?.longName ?? null;
  return {
    lat: loc.lat,
    lng: loc.lng,
    town: part('locality') ?? part('administrative_area_level_3'),
    area: part('sublocality') ?? part('neighborhood'),
    state: part('administrative_area_level_1'),
  };
}

/** Customer wording for a failed PIN lookup. */
export function pinErrorMessage(error: unknown, pin: string): string {
  return error instanceof Error && error.message === 'places-down'
    ? 'PIN search is not available right now. Tap “Use my location” instead.'
    : `We couldn't find PIN code ${pin}. Check it, or use your location.`;
}

/** The browser's position, asked only after a tap. */
export function browserPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60 * 1000 },
    );
  });
}

export function positionErrorMessage(error: unknown): string {
  const m = error instanceof Error ? error.message : '';
  if (m === 'unsupported') return 'This browser cannot share your location. Enter your PIN code instead.';
  if (m === 'denied') return 'Location is blocked for this site. Enter your PIN code instead.';
  return 'Could not get your location. Enter your PIN code instead.';
}
