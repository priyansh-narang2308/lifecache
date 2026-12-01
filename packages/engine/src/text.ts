import type { KnownPlace } from "./types";

export interface PlaceMention {
  placeId: string;
  /** True for "not Room 204", "isn't in the library". */
  negated: boolean;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const NEGATION_BEFORE =
  /\b(not|isn't|isnt|wasn't|wasnt|never|no longer)\s+(in\s+|at\s+|the\s+)*$/;

/**
 * Find places named in free text (OCR, transcripts, messages, calendar locations).
 * Longer names win over shorter ones that overlap them ("Seminar Hall B" over "Hall B").
 */
export function placeMentions(
  text: string | undefined,
  places: KnownPlace[],
): PlaceMention[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  const names = places
    .flatMap((p) =>
      [p.name, ...(p.aliases ?? [])].map((name) => ({
        placeId: p.id,
        name: name.toLowerCase(),
      })),
    )
    .sort((a, b) => b.name.length - a.name.length);

  const taken: [number, number][] = [];
  const found = new Map<string, PlaceMention>();
  for (const { placeId, name } of names) {
    const re = new RegExp(`(^|[^a-z0-9])${escape(name)}(?=$|[^a-z0-9])`, "g");
    for (let m = re.exec(lower); m; m = re.exec(lower)) {
      const start = m.index + m[1]!.length;
      const end = start + name.length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      taken.push([start, end]);
      const negated = NEGATION_BEFORE.test(
        lower.slice(Math.max(0, start - 20), start),
      );
      const prior = found.get(placeId);
      // A positive mention anywhere outweighs a negated one.
      if (!prior || (prior.negated && !negated))
        found.set(placeId, { placeId, negated });
    }
  }
  return [...found.values()];
}

/** The place a location string most likely refers to, if any (e.g. a calendar entry's location). */
export function resolvePlace(
  text: string | undefined,
  places: KnownPlace[],
): string | undefined {
  return placeMentions(text, places).find((m) => !m.negated)?.placeId;
}

const STOPWORDS = new Set(
  "a an the and or of in on at to for with my me i we our you your what when where who how did do does was were is are be been happened happen during about from this that last".split(
    " ",
  ),
);

/** Lower-cased content words, for keyword matching. */
export function keywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}
