import type { Rng } from "./rng.js";

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

export interface LatLng {
  lat: number;
  lng: number;
}

/** Great-circle distance in metres. */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

/** Move a point by metres north and east (fine at city scale). */
export function offsetM(p: LatLng, northM: number, eastM: number): LatLng {
  return {
    lat: p.lat + (northM / EARTH_RADIUS_M) * (180 / Math.PI),
    lng: p.lng + (eastM / (EARTH_RADIUS_M * Math.cos(toRad(p.lat)))) * (180 / Math.PI),
  };
}

/** Linear interpolation between two points (fine for short legs). */
export function lerp(a: LatLng, b: LatLng, f: number): LatLng {
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
}

/** A GPS reading of a true position: Gaussian error scaled to the reported accuracy. */
export function noisyFix(rng: Rng, truth: LatLng, accuracyM: number): LatLng {
  // Android reports accuracy as the 68% confidence radius, i.e. roughly one standard deviation.
  return offsetM(truth, rng.normal(0, accuracyM / Math.SQRT2), rng.normal(0, accuracyM / Math.SQRT2));
}

/** Round coordinates to 6 decimals (~10 cm), as phones store them. */
export function round6(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 };
}
