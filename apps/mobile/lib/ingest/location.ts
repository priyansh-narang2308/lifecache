import type { Observation } from '@lifecache/engine';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as repo from '../db/repo';
import type { Adapter } from './types';

const TASK = 'lifecache.location';
const ID = 'location';

/** How readings are being recorded right now. */
type Mode = 'background' | 'while-open' | 'off';
let mode: Mode = 'off';
let watcher: Location.LocationSubscription | undefined;

function toObservation(fix: Location.LocationObject): Observation {
  return {
    id: `${ID}/${fix.timestamp}`,
    source: 'location',
    time: { at: fix.timestamp, clock: 'system-event' },
    geo: {
      lat: fix.coords.latitude,
      lng: fix.coords.longitude,
      ...(fix.coords.accuracy ? { accuracyM: Math.round(fix.coords.accuracy) } : {}),
    },
    label: 'Location reading',
    meta: {},
  };
}

/** Save readings straight into the phone's dataset; the timeline picks them up on its next rebuild. */
function record(fixes: Location.LocationObject[]) {
  if (!fixes.length) return;
  repo.ensurePhone();
  const latest = Math.max(...fixes.map((f) => f.timestamp));
  repo.addRecords(repo.PHONE, ID, fixes.map(toObservation), latest);
}

// The OS wakes the app with batches of readings, even when it isn't open.
// Defined at load, before anything starts the task, as TaskManager requires.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (!error && data?.locations) record(data.locations);
});

/**
 * Record in the background when the OS allows it (an installed build with "Always"
 * access); otherwise record while LifeCache is open, so the feature still works in
 * Expo Go or with "While Using" access.
 */
async function startRecording(): Promise<Mode> {
  const background = await Location.getBackgroundPermissionsAsync().catch(() => undefined);
  if (background?.granted) {
    try {
      // Starting again with the same task updates its options, so a running recording
      // always uses these.
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.Balanced,
        // Enough to tell places apart, sparing the battery: a reading after moving 50 m
        // (Android: at most every 2 minutes), handed over in batches once a minute.
        distanceInterval: 50,
        timeInterval: 2 * 60_000,
        deferredUpdatesInterval: 60_000,
        // iOS would pause updates while you sit still and may not resume them: gaps in the day.
        pausesUpdatesAutomatically: false,
        activityType: Location.ActivityType.Other,
        showsBackgroundLocationIndicator: false,
        foregroundService: {
          notificationTitle: 'LifeCache',
          notificationBody: 'Noting where you are. It stays on this phone.',
        },
      });
      return (mode = 'background');
    } catch {
      // Background modes aren't available here (Expo Go): fall through to while-open.
    }
  }
  watcher ??= await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, distanceInterval: 25, timeInterval: 60_000 },
    (fix) => record([fix])
  );
  return (mode = 'while-open');
}

async function stopRecording() {
  watcher?.remove();
  watcher = undefined;
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
  mode = 'off';
}

/** Where you are, noted by this phone as you go. */
export const location: Adapter = {
  kind: 'sync',
  label: 'Location',
  untouched: 'LifeCache stops noting where you are.',

  async requestAccess() {
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (!foreground.granted) return 'denied';
    const background = await Location.requestBackgroundPermissionsAsync().catch(() => undefined);
    return background?.granted ? 'granted' : 'limited';
  },

  async hasAccess() {
    return (await Location.getForegroundPermissionsAsync()).granted;
  },

  status: () =>
    mode === 'background'
      ? 'Recording in the background'
      : mode === 'while-open'
        ? 'Recording while LifeCache is open'
        : undefined,

  disconnect: stopRecording,

  async index(cursor, emit) {
    await startRecording();
    // One reading now, so a freshly connected phone has somewhere to start.
    const here = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }).catch(() => null);
    emit(here ? [toObservation(here)] : [], here?.timestamp ?? cursor, { done: here ? 1 : 0 });
  },
};
