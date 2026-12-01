/**
 * Text read off a screenshot (on-device OCR) → the text LifeCache keeps for search.
 *
 * Recognisers return one line per printed line, so a sentence that wrapped on
 * screen arrives in pieces, and the status bar's clock comes first. This drops
 * the clock and rejoins lines that carry on mid-sentence.
 */

/** A lone time like "09:45" in the first lines is the status bar, not content. */
const STATUS_CLOCK = /^\d{1,2}[:.]\d{2}$/;
const STATUS_LINES = 2;
const MAX_CHARS = 2_000;

export function cleanScreenText(lines: string[]): string {
  const kept = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l, i) => !(i < STATUS_LINES && STATUS_CLOCK.test(l)));

  const joined: string[] = [];
  for (const line of kept) {
    const previous = joined[joined.length - 1];
    // A line starting in lower case continues the one before ("…power is" / "wasted at night").
    if (previous !== undefined && /^[a-z]/.test(line) && !/[.!?:]$/.test(previous)) {
      joined[joined.length - 1] = `${previous} ${line}`;
    } else {
      joined.push(line);
    }
  }
  return joined.join("\n").slice(0, MAX_CHARS);
}
