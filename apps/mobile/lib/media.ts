import type { Observation } from '@lifecache/engine';
import { DEMO_MEDIA } from './demo-media.generated';

/** A bundled demo file, or a file on this phone (photo library, recordings). */
export type Media = number | { uri: string };

/** The picture or recording behind a record, when there is one to show. */
export function mediaOf(o: Observation | undefined): Media | undefined {
  if (!o) return undefined;
  const bundled = typeof o.meta.fileName === 'string' ? DEMO_MEDIA[o.meta.fileName] : undefined;
  return bundled ?? (typeof o.meta.uri === 'string' ? { uri: o.meta.uri } : undefined);
}

/** Height over width from the record's own size, else the fallback (the demo's photos are 4:3). */
export function aspectOf(o: Observation, fallback: number): number {
  const { width, height } = o.meta;
  return typeof width === 'number' && typeof height === 'number' && width > 0
    ? height / width
    : fallback;
}
