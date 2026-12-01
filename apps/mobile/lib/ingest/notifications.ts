import { notificationRecords } from '@lifecache/engine';
import { android } from '@/modules/lifecache-android';
import { Platform } from 'react-native';
import type { Adapter } from './types';

/** What reached you, as notifications: logged on the phone from when access is turned on. */
export const notifications: Adapter = {
  kind: 'sync',
  label: 'Notifications',
  untouched:
    'LifeCache’s own log of them is deleted; turn Notification access off in Settings to stop it.',
  setup: '/access/notifications',

  unavailable: () =>
    Platform.OS !== 'android'
      ? { short: 'Android only', long: 'iPhone doesn’t let apps read other apps’ notifications.' }
      : !android
        ? {
            short: 'Needs the app',
            long: 'Reading notifications needs the installed LifeCache app; Expo Go can’t load it.',
          }
        : undefined,

  async requestAccess() {
    return android?.hasNotificationAccess() ? 'granted' : 'denied';
  },

  async hasAccess() {
    return android?.hasNotificationAccess() ?? false;
  },

  async index(cursor, emit) {
    if (!android) return;
    const { notifications: logged, labels, ignore } = await android.queryNotifications(cursor ?? 0);
    const records = notificationRecords(logged, { labels, ignore });
    const newest = logged.reduce((t, n) => Math.max(t, n.postTime), cursor ?? 0);
    emit(records, newest, { done: logged.length });
  },

  async disconnect() {
    android?.clearNotifications();
  },
};
