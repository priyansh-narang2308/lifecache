import * as Haptics from 'expo-haptics';
import Storage from 'expo-sqlite/kv-store';
import * as React from 'react';

/**
 * App preferences (Settings). Kept in the key-value store, apart from your data:
 * "Delete everything" removes what LifeCache learnt about you, not how you like the app.
 */
export type Preferences = {
  /** Taps and confirmations you can feel. */
  haptics: boolean;
  /** The chime when the launch animation's cards meet. */
  sound: boolean;
  /** Face ID, Touch ID or the phone's passcode before LifeCache opens. */
  appLock: boolean;
};

const KEY = 'lifecache.preferences.v1';
const DEFAULTS: Preferences = { haptics: true, sound: true, appLock: false };

function load(): Preferences {
  try {
    return { ...DEFAULTS, ...JSON.parse(Storage.getItemSync(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function preferences(): Preferences {
  return current;
}

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  current = { ...current, [key]: value };
  Storage.setItemSync(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

export function usePreferences(): Preferences {
  return React.useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, preferences);
}

/** Haptic feedback that respects the Haptics setting. Every haptic in the app goes through here. */
export const haptic = {
  /** Choosing between options: tabs, chips, map pins. */
  selection: () => current.haptics && Haptics.selectionAsync().catch(() => {}),
  /** A button press. */
  light: () => current.haptics && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  /** Starting something that takes a while, like recording. */
  medium: () => current.haptics && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
  /** Something finished and was saved. */
  success: () =>
    current.haptics && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};
