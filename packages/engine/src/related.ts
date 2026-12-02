/**
 * Words related to a question's topic, so "the talk" finds the presentation and "where I
 * ate" finds the canteen. An app can add on-device embeddings (iPhone); the built-in list
 * below works everywhere, offline, with no model.
 */

export interface RelatedMatch {
  word: string;
  /** How close in meaning, 0–1. An exact word counts 1; related words count less. */
  weight: number;
}

/** Words from `vocabulary` (the evidence's own words) related to `topic`. */
export type RelatedWords = (topic: string, vocabulary: string[]) => RelatedMatch[];

/** Everyday groups of words people use for the same thing. Words are stems (see `stem`). */
const GROUPS: string[][] = [
  ["presentation", "present", "talk", "pitch", "slide", "deck", "demo", "speech"],
  ["lecture", "class", "lesson", "lab", "seminar", "tutorial", "course"],
  ["exam", "test", "quiz", "revision", "revise", "study", "assignment"],
  ["lunch", "dinner", "breakfast", "brunch", "snack", "meal", "food", "eat", "ate", "canteen", "restaurant", "mess"],
  ["coffee", "cafe", "tea", "chai"],
  ["gym", "workout", "exercise", "run", "training"],
  ["meeting", "meet", "call", "zoom", "standup", "sync"],
  ["doctor", "clinic", "hospital", "appointment", "checkup"],
  ["movie", "film", "cinema"],
  ["trip", "travel", "outing", "visit", "tour"],
  ["shopping", "shop", "mall", "store", "bought", "buy"],
  ["photo", "picture", "pic", "selfie"],
  ["screenshot", "screen"],
  ["voice", "audio", "memo", "record", "recording", "transcript"],
  ["document", "doc", "pdf", "file", "report"],
  ["message", "text", "chat", "whatsapp"],
  ["home", "house", "flat", "hostel"],
];

/** Weight of a word from the built-in groups: below an exact match, above a stray mention. */
const GROUP_WEIGHT = 0.6;

/** A plain English stem, so "slides", "presenting" and "meetings" match their groups. */
export function stem(word: string): string {
  const w = word.toLowerCase();
  if (w.length <= 4) return w;
  if (w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.endsWith("ing") && w.length > 6) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 5) return w.slice(0, -2);
  if (w.endsWith("es") && /(ch|sh|ss|x)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

const GROUP_OF = new Map<string, number>();
GROUPS.forEach((group, i) => group.forEach((w) => GROUP_OF.set(w, i)));

/** Related words from the built-in groups. */
export const builtinRelated: RelatedWords = (topic, vocabulary) => {
  const group = GROUP_OF.get(stem(topic));
  if (group === undefined) return [];
  const own = stem(topic);
  return vocabulary
    .filter((w) => stem(w) !== own && GROUP_OF.get(stem(w)) === group)
    .map((word) => ({ word, weight: GROUP_WEIGHT }));
};

/** Several sources of related words as one, keeping each word's best weight. */
export function combineRelated(...sources: RelatedWords[]): RelatedWords {
  return (topic, vocabulary) => {
    const best = new Map<string, number>();
    for (const source of sources)
      for (const { word, weight } of source(topic, vocabulary)) best.set(word, Math.max(best.get(word) ?? 0, weight));
    return [...best].map(([word, weight]) => ({ word, weight })).sort((a, b) => b.weight - a.weight);
  };
}
