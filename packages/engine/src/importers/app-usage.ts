import type { Millis, Observation } from "../types";

/**
 * Android app-usage events (UsageStatsManager) → "PowerPoint in use" sessions.
 *
 * Android logs when an app's screen comes to the front (RESUMED) and goes away
 * (PAUSED / STOPPED), plus when the screen turns off and when the phone shuts
 * down. A session runs from an app coming to the front until something else
 * does, it goes away, or the screen turns off.
 */

/** UsageEvents.Event types this reads. */
export const USAGE_EVENT = {
  RESUMED: 1,
  PAUSED: 2,
  STOPPED: 23,
  SCREEN_OFF: 16,
  SHUTDOWN: 26,
} as const;

export interface UsageEvent {
  packageName: string;
  type: number;
  time: Millis;
}

export interface UsageOptions {
  /** App names by package, e.g. "com.microsoft.office.powerpoint" → "PowerPoint". */
  labels: Record<string, string>;
  /** Packages that aren't apps someone used: launchers, system UI, LifeCache itself. */
  ignore?: string[];
  /** Shorter sessions are glances, not use. Default 30 s. */
  minMs?: Millis;
  /** Sessions of one app this close together are one session. Default 60 s. */
  mergeGapMs?: Millis;
  /** Time to close a session still open at the end (now). */
  until: Millis;
}

interface Session {
  packageName: string;
  start: Millis;
  end: Millis;
}

/** A readable name for an app without a label: "com.microsoft.office.powerpoint" → "Powerpoint". */
function fallbackName(packageName: string): string {
  const last = packageName.split(".").pop() ?? packageName;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export function usageSessions(events: UsageEvent[], options: UsageOptions): Observation[] {
  const ignore = new Set(options.ignore ?? []);
  const minMs = options.minMs ?? 30_000;
  const mergeGapMs = options.mergeGapMs ?? 60_000;
  const sorted = [...events].sort((a, b) => a.time - b.time);

  // 1. Sessions: from an app coming to the front until anything ends it.
  const sessions: Session[] = [];
  let open: Session | undefined;
  const close = (at: Millis) => {
    if (open && at > open.start) sessions.push({ ...open, end: at });
    open = undefined;
  };
  for (const e of sorted) {
    if (e.type === USAGE_EVENT.RESUMED) {
      close(e.time); // another app (or the launcher) came to the front
      if (!ignore.has(e.packageName)) open = { packageName: e.packageName, start: e.time, end: e.time };
    } else if (e.type === USAGE_EVENT.PAUSED || e.type === USAGE_EVENT.STOPPED) {
      if (open?.packageName === e.packageName) close(e.time);
    } else if (e.type === USAGE_EVENT.SCREEN_OFF || e.type === USAGE_EVENT.SHUTDOWN) {
      close(e.time);
    }
  }
  close(options.until);

  // 2. Rejoin a session split by a dialog or a quick notification, then drop glances.
  const merged: Session[] = [];
  for (const s of sessions) {
    const last = merged[merged.length - 1];
    if (last?.packageName === s.packageName && s.start - last.end <= mergeGapMs) last.end = Math.max(last.end, s.end);
    else merged.push({ ...s });
  }

  return merged
    .filter((s) => s.end - s.start >= minMs)
    .map((s) => {
      const app = options.labels[s.packageName] ?? fallbackName(s.packageName);
      return {
        id: `usage/${s.packageName}@${s.start}`,
        source: "usage",
        time: { at: s.start, end: s.end, clock: "system-event" },
        label: `${app} in use`,
        meta: { app, packageName: s.packageName },
      };
    });
}
