import { usageSessions } from '@lifecache/engine';
import { Platform } from 'react-native';
import { android } from '@/modules/lifecache-android';
import type { Adapter } from './types';

/** Android keeps about a week of usage events. */
const HISTORY_DAYS = 7;
/** Each run re-reads this much before the last one, so a session it saw half of is completed. */
const OVERLAP_MS = 60 * 60_000;
const DAY = 86_400_000;

/** Which apps you used and when: Android's own usage log, read on this phone. */
export const usage: Adapter = {
  kind: 'sync',
  label: 'App activity',
  untouched: 'Usage access stays on in Settings until you turn it off there.',
  setup: '/access/usage',

  unavailable: () =>
    Platform.OS !== 'android'
      ? { short: 'Android only', long: 'iPhone doesn’t let apps read which apps you used.' }
      : !android
        ? {
            short: 'Needs the app',
            long: 'Reading app activity needs the installed LifeCache app; Expo Go can’t load it.',
          }
        : undefined,

  // Usage access is granted in Settings, not by a prompt: the setup screen opens it.
  async requestAccess() {
    return android?.hasUsageAccess() ? 'granted' : 'denied';
  },

  async hasAccess() {
    return android?.hasUsageAccess() ?? false;
  },

  async index(cursor, emit) {
    if (!android) return;
    const now = Date.now();
    const from = Math.max(now - HISTORY_DAYS * DAY, (cursor ?? 0) - OVERLAP_MS);
    const { events, labels, ignore } = await android.queryUsage(from, now);
    const sessions = usageSessions(events, { labels, ignore, until: now });
    // Replaces the re-read window, so a session cut off by the last run is stored whole.
    emit(sessions, now, { done: events.length }, from);
  },
};
