/**
 * Times written into file names by recorders and messaging apps. Kept free of
 * device APIs so it can be tested on its own.
 */

/**
 * When a recorder named the file after its start: "Recording_20261126_101524",
 * "AUDIO-2026-11-26-10-15-24", "VoiceNote 2026-11-26 at 10.15.24". Local time.
 */
export function timeFromName(name: string): number | undefined {
  const m =
    /(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?:[-_ T]|\sat\s)(\d{2})[-_.:]?(\d{2})[-_.:]?(\d{2})/.exec(
      name
    );
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
  const t = new Date(y!, mo! - 1, d!, h!, mi!, s!).getTime();
  return Number.isFinite(t) && t <= Date.now() ? t : undefined;
}
