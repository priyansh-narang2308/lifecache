import type { Millis, Observation } from "../types";

/**
 * Android notifications, as LifeCache's listener logged them on the phone
 * (apps/mobile/modules/lifecache-android), → notification observations.
 *
 * A notification is good evidence of when something reached you: a message from
 * Rohan at 10:21, a ride arriving, a payment. Updates to one notification (a
 * chat that keeps growing, a download's progress) share a key and are kept once
 * per minute of change; system chatter is left out.
 */

export interface LoggedNotification {
  /** Android's notification key: stays the same while one notification is updated. */
  key: string;
  packageName: string;
  postTime: Millis;
  title?: string;
  text?: string;
  /** Notification.category, e.g. "msg", "call", "progress". */
  category?: string;
}

export interface NotificationOptions {
  /** App names by package. */
  labels: Record<string, string>;
  /** Packages to leave out (LifeCache itself, system UI). */
  ignore?: string[];
}

/** Categories that say nothing about what happened to you. */
const NOISE = new Set(["progress", "service", "sys", "transport", "status", "navigation"]);
/** Updates to one notification closer together than this are one record. */
const UPDATE_MS = 60_000;
const TEXT_CHARS = 200;

const appName = (pkg: string, labels: Record<string, string>) => {
  const last = pkg.split(".").pop() ?? pkg;
  return labels[pkg] ?? last.charAt(0).toUpperCase() + last.slice(1);
};

export function notificationRecords(logged: LoggedNotification[], options: NotificationOptions): Observation[] {
  const ignore = new Set(options.ignore ?? []);
  const lastKept = new Map<string, Millis>();
  const out: Observation[] = [];
  for (const n of [...logged].sort((a, b) => a.postTime - b.postTime)) {
    if (ignore.has(n.packageName) || (n.category && NOISE.has(n.category))) continue;
    const title = n.title?.trim();
    const text = n.text?.trim().slice(0, TEXT_CHARS);
    if (!title && !text) continue;
    const previous = lastKept.get(n.key);
    if (previous !== undefined && n.postTime - previous < UPDATE_MS) continue;
    lastKept.set(n.key, n.postTime);
    const app = appName(n.packageName, options.labels);
    out.push({
      id: `notifications/${n.packageName}@${n.postTime}`,
      source: "notification",
      time: { at: n.postTime, clock: "system-event" },
      ...(text ? { text } : {}),
      label: `${app} notification`,
      meta: { app, packageName: n.packageName, title, category: n.category },
    });
  }
  return out;
}
