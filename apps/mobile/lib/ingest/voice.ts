import type { Observation } from '@lifecache/engine';
import { ai } from '@/modules/lifecache-ai';
import { Directory, File, Paths } from 'expo-file-system';
import { timeFromName } from './file-names';
import type { Adapter } from './types';

/**
 * Voice notes live in LifeCache's own documents folder: recordings are made there,
 * and imported audio is copied there (the picker's copy is in a cache iOS may clear).
 */
const folder = () => new Directory(Paths.document, 'voice');

/** Space the kept voice notes take, in bytes. */
export function voiceBytes(): number {
  const dir = folder();
  return dir.exists ? (dir.size ?? 0) : 0;
}

function ensureFolder(): Directory {
  const dir = folder();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "20261126-101524" in local time, for file names. */
function stamp(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function observation(
  id: string,
  file: File,
  at: number,
  clock: 'system-event' | 'file-mtime',
  durationMs?: number
): Observation {
  return {
    id,
    source: 'voice',
    time: { at, ...(durationMs ? { end: at + durationMs } : {}), clock },
    label: `Voice note ${file.name}`,
    meta: { fileName: file.name, uri: file.uri, ...(durationMs ? { durationMs } : {}) },
  };
}

/**
 * Add what was said, recognised on the phone, so Ask can find it. Without the native
 * module (Expo Go), with speech recognition off, or if nothing was recognised, the note
 * is kept without text.
 */
async function withTranscript(o: Observation): Promise<Observation> {
  if (!ai || typeof o.meta.uri !== 'string') return o;
  try {
    const { text } = await ai.transcribe(o.meta.uri);
    return text.trim() ? { ...o, text: text.trim() } : o;
  } catch {
    return o;
  }
}

/** Keep a recording made in LifeCache: move it into the voice folder and describe it. */
export async function keepRecording(
  uri: string,
  startedAt: number,
  durationMs: number
): Promise<Observation> {
  const file = new File(uri);
  const extension = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : '.m4a';
  const kept = new File(ensureFolder(), `Recording_${stamp(startedAt)}${extension}`);
  if (kept.exists) kept.delete();
  await file.move(kept);
  // The phone logged when recording started: as trustworthy as any system event.
  return withTranscript(
    observation(`voice/${startedAt}`, kept, startedAt, 'system-event', durationMs)
  );
}

/** Your voice notes: recorded in LifeCache, or audio files you share or pick. */
export const voice: Adapter = {
  kind: 'import',
  label: 'Voice notes',
  untouched: 'The copies kept by LifeCache are deleted; your original files are not touched.',
  create: { label: 'Record a voice note', route: '/record' },
  importFile: {
    label: 'Import audio',
    howTo:
      'Pick a voice note or recording (m4a, mp3, wav, opus…). LifeCache keeps a copy on this phone and dates it from its file name, or else from when the file was last changed.',
    types: ['audio/*'],
    async parse(picked) {
      const source = new File(picked.uri);
      const fromName = timeFromName(picked.name);
      const at = fromName ?? picked.lastModified ?? Date.now();
      const kept = new File(ensureFolder(), picked.name);
      if (kept.exists) kept.delete();
      await source.copy(kept);
      const o = await withTranscript(
        observation(
          `voice/${at}-${picked.name}`,
          kept,
          at,
          fromName ? 'system-event' : 'file-mtime'
        )
      );
      const when = new Date(at).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      return {
        observations: [o],
        summary: fromName
          ? `${picked.name}, recorded ${when}.`
          : `${picked.name}, dated ${when} from when the file was last changed.`,
      };
    },
  },
  async disconnect() {
    const dir = folder();
    if (dir.exists) dir.delete();
  },
};
