import type { GeoPoint } from "./types";

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres. */
export function distanceM(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Accuracy to assume when a reading doesn't report one. */
export const DEFAULT_ACCURACY_M = 30;

export function accuracyOf(p: GeoPoint): number {
  return p.accuracyM && p.accuracyM > 0 ? p.accuracyM : DEFAULT_ACCURACY_M;
}
