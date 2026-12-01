import type { Source } from '@lifecache/engine';
import { calendar } from './calendar';
import { documents } from './documents';
import { location } from './location';
import { notifications } from './notifications';
import { photos } from './photos';
import { timeline } from './timeline';
import { usage } from './usage';
import { voice } from './voice';
import { whatsapp } from './whatsapp';
import type { Adapter } from './types';

export { pickFile } from './files';
export { keepRecording, voiceBytes } from './voice';
export type { Access, Adapter, Ask, FileImport, Progress } from './types';

/** Every source LifeCache can read on this phone, by id. Record ids start with `<id>/`. */
export const ADAPTERS = {
  photos,
  calendar,
  location,
  timeline,
  voice,
  whatsapp,
  documents,
  usage,
  notifications,
} satisfies Record<string, Adapter>;

export type AdapterId = keyof typeof ADAPTERS;

/** Which kinds of evidence each source produces (for the Sources list). */
export const ADAPTER_SOURCES: Record<AdapterId, Source[]> = {
  photos: ['photo', 'screenshot'],
  calendar: ['calendar'],
  location: ['location'],
  timeline: ['location'],
  voice: ['voice'],
  whatsapp: ['message'],
  documents: ['document'],
  usage: ['usage'],
  notifications: ['notification'],
};
