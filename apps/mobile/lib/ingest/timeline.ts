import { parseGoogleTimeline } from '@lifecache/engine';
import { File } from 'expo-file-system';
import type { Adapter } from './types';

/** An import keeps this much history; older days would slow every rebuild for little gain. */
const IMPORT_DAYS = 90;
const DAY = 86_400_000;

/** Where you went before LifeCache was installed: a Google Maps Timeline export, read on this phone. */
export const timeline: Adapter = {
  kind: 'import',
  label: 'Google Maps Timeline',
  untouched: 'The export file and your Google account are not touched.',
  importFile: {
    label: 'Import a Timeline export',
    howTo:
      'In Google Maps, open Settings → Location & privacy → Export Timeline data and save the file. Then pick it here: the last 90 days are read, on this phone.',
    types: ['application/json', 'public.json', 'text/plain'],
    async parse(file) {
      let json: unknown;
      try {
        json = JSON.parse(await new File(file.uri).text());
      } catch {
        throw new Error(`${file.name} isn't a Timeline export: it isn't a JSON file.`);
      }
      const { observations, format } = parseGoogleTimeline(json, {
        since: Date.now() - IMPORT_DAYS * DAY,
        idPrefix: 'timeline',
      });
      if (!format) throw new Error(`${file.name} isn't a Google Maps Timeline export.`);
      const days = new Set(observations.map((o) => new Date(o.time.at).toDateString())).size;
      return {
        observations,
        summary: observations.length
          ? `${observations.length.toLocaleString()} readings over ${days} ${days === 1 ? 'day' : 'days'}.`
          : 'This export has nothing from the last 90 days.',
      };
    },
  },
};
