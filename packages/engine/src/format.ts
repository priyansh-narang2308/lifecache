import type { Millis } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

/** "10:21" in the user's local time. */
export function localClock(t: Millis, utcOffsetMinutes: number): string {
  const d = new Date(t + utcOffsetMinutes * 60_000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "2026-11-26" in the user's local time. */
export function localDate(t: Millis, utcOffsetMinutes: number): string {
  return new Date(t + utcOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

export function minutesBetween(a: Millis, b: Millis): number {
  return Math.round(Math.abs(b - a) / 60_000);
}
