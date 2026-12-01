import type { KnownPlace } from '@lifecache/engine';

/** "340 m", "5.4 km". */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** "Seminar Hall B, Admin Block" → "Seminar Hall B". */
export const shortName = (p: KnownPlace) => p.name.split(',')[0]!.trim();

/** "Seminar Hall B, Admin Block" → ["Admin Block"]. */
export function restOf(p: KnownPlace): string[] {
  const rest = p.name.split(',').slice(1).join(',').trim();
  return rest ? [rest] : [];
}
