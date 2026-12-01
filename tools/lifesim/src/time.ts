/**
 * Time helpers. All instants are epoch milliseconds (UTC). Local formatting
 * uses a fixed offset, because the generator models one person in one timezone
 * (India has no daylight saving, so a fixed +05:30 is exact).
 */
export type Millis = number;

export const MINUTE = 60_000;
export const SECOND = 1_000;

export interface Zone {
  name: string;
  offsetMinutes: number;
}

export const IST: Zone = { name: "Asia/Kolkata", offsetMinutes: 330 };

/** Epoch ms for a local wall-clock time, e.g. at("2026-11-26", "09:12", IST). */
export function at(date: string, time: string, zone: Zone): Millis {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi, s = 0] = time.split(":").map(Number);
  if ([y, mo, d, h, mi].some((n) => n === undefined || Number.isNaN(n))) {
    throw new Error(`Invalid local time: ${date} ${time}`);
  }
  return Date.UTC(y!, mo! - 1, d!, h!, mi!, s) - zone.offsetMinutes * MINUTE;
}

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function localParts(t: Millis, zone: Zone): LocalParts {
  const d = new Date(t + zone.offsetMinutes * MINUTE);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** EXIF DateTimeOriginal format: "2026:11:26 10:21:07" (local time, no offset — as most phones write it). */
export function exifDateTime(t: Millis, zone: Zone): string {
  const p = localParts(t, zone);
  return `${p.year}:${pad(p.month)}:${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

/** Compact stamp used in Android file names: "20261126_102107" (sep "_") or "20261126-102107". */
export function fileStamp(t: Millis, zone: Zone, sep = "_"): string {
  const p = localParts(t, zone);
  return `${p.year}${pad(p.month)}${pad(p.day)}${sep}${pad(p.hour)}${pad(p.minute)}${pad(p.second)}`;
}

/** WhatsApp (Android, India locale) export stamp: "26/11/26, 10:45 am". */
export function whatsappStamp(t: Millis, zone: Zone): string {
  const p = localParts(t, zone);
  const hour12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const meridiem = p.hour < 12 ? "am" : "pm";
  return `${pad(p.day)}/${pad(p.month)}/${pad(p.year % 100)}, ${hour12}:${pad(p.minute)} ${meridiem}`;
}

/** ISO 8601 with the zone's offset, e.g. "2026-11-26T10:21:07+05:30". */
export function isoLocal(t: Millis, zone: Zone): string {
  const p = localParts(t, zone);
  const sign = zone.offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(zone.offsetMinutes);
  return (
    `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** iCalendar UTC stamp: "20261126T043000Z". */
export function icsUtc(t: Millis): string {
  const d = new Date(t);
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

/** "10:21" local clock time, for human-readable output. */
export function clock(t: Millis, zone: Zone): string {
  const p = localParts(t, zone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Day of week for a "YYYY-MM-DD" date, 0 = Sunday. */
export function weekday(date: string): number {
  const [y, mo, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, mo! - 1, d!)).getUTCDay();
}
