import { cleanScreenText, type Observation } from '@lifecache/engine';
import { ocr } from '@/modules/lifecache-ocr';
import {
  AssetField,
  getPermissionsAsync,
  MediaSubtype,
  MediaType,
  Query,
  requestPermissionsAsync,
  type Asset,
  type GranularPermission,
} from 'expo-media-library';
import { Platform } from 'react-native';
import type { Adapter } from './types';

/** The first index reads this far back; later runs read only what is newer. */
const FIRST_INDEX_DAYS = 30;
const PAGE = 40;
const DAY = 86_400_000;

/** Photos and screenshots, not videos. */
const PERMISSIONS: GranularPermission[] = ['photo'];

/** iOS tags screenshots; Android only names them ("Screenshot_20261126-094526.png"). */
async function isScreenshot(asset: Asset, filename: string): Promise<boolean> {
  if (Platform.OS === 'ios')
    return (await asset.getMediaSubtypes()).includes(MediaSubtype.SCREENSHOT);
  return /^screenshot/i.test(filename);
}

/**
 * Whether the photo carries the camera's own timestamp. iOS nests EXIF tags under
 * "{Exif}"; Android returns them flat. Saved and downloaded images usually don't have it.
 */
function hasCameraTime(exif: Record<string, unknown>): boolean {
  const nested = exif['{Exif}'] as Record<string, unknown> | undefined;
  return Boolean(nested?.DateTimeOriginal ?? exif.DateTimeOriginal);
}

/**
 * The text in a screenshot, read on the phone (Apple Vision / ML Kit), so Ask can find
 * it. Without the native module (Expo Go), or if reading fails, the screenshot is kept
 * without text.
 */
async function screenText(uri: string): Promise<string | undefined> {
  if (!ocr) return undefined;
  try {
    return cleanScreenText((await ocr.recognize(uri)).lines) || undefined;
  } catch {
    return undefined;
  }
}

/** One library item as an observation, in the same shape as the engine's other sources. */
async function toObservation(asset: Asset): Promise<Observation | undefined> {
  const info = await asset.getInfo();
  if (info.creationTime === null) return undefined; // no time, nothing to place it by
  const id = `photos/${asset.id}`;
  const meta = { fileName: info.filename, uri: info.uri, width: info.width, height: info.height };

  if (await isScreenshot(asset, info.filename)) {
    const text = await screenText(info.uri);
    // The phone writes a screenshot's time the moment it is taken.
    return {
      id,
      source: 'screenshot',
      time: { at: info.creationTime, clock: 'system-event' },
      ...(text ? { text } : {}),
      label: `Screenshot ${info.filename}`,
      meta,
    };
  }
  const [location, exif] = await Promise.all([
    asset.getLocation(),
    asset.getExif().catch(() => ({})),
  ]);
  return {
    id,
    source: 'photo',
    // Without a camera timestamp the time is only the file's: weaker evidence.
    time: { at: info.creationTime, clock: hasCameraTime(exif) ? 'exif' : 'file-mtime' },
    ...(location ? { geo: { lat: location.latitude, lng: location.longitude } } : {}),
    label: `Photo ${info.filename}`,
    meta,
  };
}

/** The photo library: when each photo was taken, where (from its own GPS tags), and screenshots. */
export const photos: Adapter = {
  kind: 'sync',
  label: 'Photos & screenshots',
  untouched: 'Your photos themselves are not touched.',

  async requestAccess() {
    const p = await requestPermissionsAsync(false, PERMISSIONS);
    if (!p.granted) return 'denied';
    return p.accessPrivileges === 'limited' ? 'limited' : 'granted';
  },

  async hasAccess() {
    return (await getPermissionsAsync(false, PERMISSIONS)).granted;
  },

  async index(cursor, emit) {
    // Everything newer than the last run (or the last 30 days), oldest first, so the
    // cursor only moves forward. Paging by offset under a fixed bound keeps photos
    // that share a timestamp (bursts) from being skipped.
    const after = cursor ?? Date.now() - FIRST_INDEX_DAYS * DAY;
    let newest = cursor;
    for (let offset = 0; ; offset += PAGE) {
      const page = await new Query()
        .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
        .gt(AssetField.CREATION_TIME, after)
        .orderBy({ key: AssetField.CREATION_TIME, ascending: true })
        .offset(offset)
        .limit(PAGE)
        .exe();
      const batch = (await Promise.all(page.map(toObservation))).filter((o): o is Observation =>
        Boolean(o)
      );
      for (const o of batch) newest = Math.max(newest ?? 0, o.time.at);
      emit(batch, newest, { done: offset + page.length });
      if (page.length < PAGE) return;
    }
  },
};
