import { ServiceArea } from '../catalog/catalog.models';

/**
 * Great-circle distance in metres. Same formula as the app
 * (lib/core/utils/haversine.dart) and the server (functions/src/shared/geo.ts).
 */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** The nearest active area whose radius covers (lat, lng), or null. */
export function nearestServiceableArea(areas: readonly ServiceArea[], lat: number, lng: number): ServiceArea | null {
  let nearest: ServiceArea | null = null;
  let best = Infinity;
  for (const area of areas) {
    if (!area.isActive || area.centerLat === null || area.centerLng === null || area.radiusMeters === null) continue;
    const d = haversineMeters(lat, lng, area.centerLat, area.centerLng);
    if (d <= area.radiusMeters && d < best) {
      nearest = area;
      best = d;
    }
  }
  return nearest;
}

/** A 6-digit Indian PIN code (first digit 1–9). */
export function isPinCode(input: string): boolean {
  return /^[1-9][0-9]{5}$/.test(input.trim());
}
