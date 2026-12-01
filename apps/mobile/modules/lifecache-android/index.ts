import type { LoggedNotification, UsageEvent } from '@lifecache/engine';
import { requireOptionalNativeModule } from 'expo';

type Named = { labels: Record<string, string>; ignore: string[] };

type LifeCacheAndroid = {
  hasUsageAccess(): boolean;
  openUsageSettings(): void;
  openAppInfo(): void;
  queryUsage(start: number, end: number): Promise<Named & { events: UsageEvent[] }>;
  hasNotificationAccess(): boolean;
  openNotificationSettings(): void;
  queryNotifications(since: number): Promise<Named & { notifications: LoggedNotification[] }>;
  clearNotifications(): void;
};

/**
 * What only Android lets LifeCache read: app usage and the notification log
 * (android/…/LifeCacheAndroidModule.kt). Undefined where the native code isn't
 * there: on iPhone, and in Expo Go, which can't load custom modules.
 */
export const android =
  requireOptionalNativeModule<LifeCacheAndroid>('LifeCacheAndroid') ?? undefined;
