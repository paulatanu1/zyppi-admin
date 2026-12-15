import { ServiceArea } from '../catalog/catalog.models';
import { haversineMeters, isPinCode, nearestServiceableArea } from './geo';

const area = (id: string, lat: number, lng: number, radius: number, isActive = true): ServiceArea =>
  ({ id, name: id, isActive, centerLat: lat, centerLng: lng, radiusMeters: radius });

describe('geo', () => {
  it('measures distance like the app (Chelyama → Purulia ≈ 32 km)', () => {
    const d = haversineMeters(23.6068, 86.553, 23.3324, 86.3617);
    expect(d).toBeGreaterThan(35_000);
    expect(d).toBeLessThan(37_000);
  });

  it('picks the nearest active area that covers the point', () => {
    const areas = [area('wide', 23.6, 86.55, 50_000), area('near', 23.61, 86.56, 5_000), area('off', 23.61, 86.56, 90_000, false)];
    expect(nearestServiceableArea(areas, 23.611, 86.561)?.id).toBe('near');
    expect(nearestServiceableArea(areas, 23.9, 86.55)?.id).toBe('wide');
    expect(nearestServiceableArea(areas, 22.5, 88.3)).toBeNull();
  });

  it('skips areas without a centre or radius', () => {
    expect(nearestServiceableArea([{ id: 'x', name: 'x', isActive: true, centerLat: null, centerLng: 1, radiusMeters: 9 }], 0, 1)).toBeNull();
  });

  it.each([['723146', true], ['023146', false], ['72314', false], ['72314a', false], [' 700001 ', true]])('PIN %s → %s', (pin, ok) => {
    expect(isPinCode(pin)).toBe(ok);
  });
});
