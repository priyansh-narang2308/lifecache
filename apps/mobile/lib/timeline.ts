import {
  localClock,
  localDate,
  type Claim,
  type Contradiction,
  type EngineConfig,
  type ExperienceGraph,
  type LifeEvent,
  type Observation,
  type Source,
} from '@lifecache/engine';

export type Tone = 'evidence' | 'inferred' | 'conflict';
export type ToneFilter = 'all' | Tone;

export type Moment = { claim: Claim; source: Source };

export type TimelineEvent = {
  event: LifeEvent;
  tone: Tone;
  placeName?: string;
  /** Things the phone directly recorded (photos, notes, files…), most telling first. */
  moments: Moment[];
  /** Evidence not shown in `moments`. */
  moreEvidence: number;
  /** Labelled guesses: bridged gaps, unseen trips, plans that didn't happen… */
  inferences: Claim[];
  /** Big conflicts (wrong room, late start, didn't happen) shown as amber blocks. */
  conflicts: Contradiction[];
  /** Small data-quality notes (GPS jumps, forwarded media). */
  notes: Contradiction[];
};

export type DayPart = {
  label: string;
  events: TimelineEvent[];
  /** When the part starts on the shown day. */
  from: number;
};

const MOMENT_RULES = new Set([
  'exif-capture',
  'screenshot-file',
  'recording-start',
  'usage-event',
  'file-modified',
  'message-timestamp',
  'received-media',
  'calendar-entry',
  'user-correction',
]);
const INFERENCE_RULES = new Set([
  'bridge-gap',
  'unseen-trip',
  'plan-unsupported',
  'plan-unverified',
  'caption-place',
  'forwarded-capture-window',
  'plan-split',
]);
/** Apps whose sessions just duplicate a photo, note or message moment. */
const NOISY_APPS = new Set(['WhatsApp', 'Camera', 'Recorder']);
const MAJOR_CONFLICTS = new Set(['spatial', 'temporal', 'existence']);
const MAX_MOMENTS = 5;

/** Order moments by how much they tell you, then by time. */
const WEIGHT: Partial<Record<Source, number>> = {
  photo: 0,
  voice: 1,
  document: 2,
  screenshot: 3,
  calendar: 4,
  message: 5,
  usage: 6,
};

function isMoment(
  claim: Claim,
  source: Source | undefined,
  observations: Map<string, Observation>
): boolean {
  if (claim.label !== 'evidence' || !MOMENT_RULES.has(claim.rule) || !source) return false;
  if (source === 'usage') {
    const app = observations.get(claim.evidenceIds[0]!)?.meta.app;
    return typeof app === 'string' && !NOISY_APPS.has(app);
  }
  if (source === 'message') {
    // Keep shared files; plain chat lines stay in the event's evidence count.
    return Boolean(observations.get(claim.evidenceIds[0]!)?.meta.attachment);
  }
  return true;
}

const DAY_MS = 86_400_000;

/** When a local day ("2026-11-26") starts, as a timestamp. */
export function dayStart(day: string, utcOffsetMinutes: number): number {
  return Date.parse(`${day}T00:00:00Z`) - utcOffsetMinutes * 60_000;
}

/** The local days that have events, oldest first. An overnight stay counts for both days. */
export function daysWithEvents(graph: ExperienceGraph, utcOffsetMinutes: number): string[] {
  const days = new Set<string>();
  for (const e of graph.events) {
    const last = localDate(Math.max(e.start, e.end - 1), utcOffsetMinutes);
    for (let day = localDate(e.start, utcOffsetMinutes); day <= last; ) {
      days.add(day);
      day = localDate(dayStart(day, utcOffsetMinutes) + DAY_MS, utcOffsetMinutes);
    }
  }
  return [...days].sort();
}

/** A day's events: everything that overlaps it, in the user's local time. */
export function eventsOn(graph: ExperienceGraph, day: string, utcOffsetMinutes: number): LifeEvent[] {
  const from = dayStart(day, utcOffsetMinutes);
  return graph.events.filter((e) => e.start < from + DAY_MS && Math.max(e.end, e.start + 1) > from);
}

/**
 * The timeline of some events, grouped into parts of the day. `dayFrom` is when the
 * shown day starts: a stay that began the night before is placed by when it enters this day.
 */
export function buildTimeline(
  graph: ExperienceGraph,
  config: EngineConfig,
  dayEvents: LifeEvent[] = graph.events,
  dayFrom = -Infinity
): DayPart[] {
  const observations = new Map(graph.observations.map((o) => [o.id, o]));
  const placeName = (id?: string) => config.places.find((p) => p.id === id)?.name;

  const events: TimelineEvent[] = dayEvents.map((event) => {
    const claims = graph.claims.filter((c) => c.eventId === event.id);
    const sourceOf = (c: Claim) => observations.get(c.evidenceIds[0] ?? '')?.source;

    const allMoments = claims
      .map((claim) => ({ claim, source: sourceOf(claim) }))
      .filter((m): m is Moment => isMoment(m.claim, m.source, observations));
    const moments = [...allMoments]
      .sort((a, b) => (WEIGHT[a.source] ?? 9) - (WEIGHT[b.source] ?? 9))
      .slice(0, MAX_MOMENTS)
      .sort((a, b) => a.claim.at - b.claim.at);

    const inferences = claims.filter(
      (c) =>
        c.label === 'inference' &&
        (INFERENCE_RULES.has(c.rule) ||
          (c.rule === 'stay-boundary' && c.statement.includes('sometime between')))
    );
    const contradictions = graph.contradictions.filter((x) => x.eventId === event.id);
    const conflicts = contradictions.filter((x) => MAJOR_CONFLICTS.has(x.type));
    const evidenceCount = event.observationIds.filter(
      (id) => observations.get(id)?.source !== 'location'
    ).length;

    return {
      event,
      tone: conflicts.length
        ? 'conflict'
        : event.kind === 'commute' || event.kind === 'planned'
          ? 'inferred'
          : 'evidence',
      placeName: placeName(event.placeId),
      moments,
      moreEvidence: Math.max(0, evidenceCount - moments.length),
      inferences,
      conflicts,
      notes: contradictions.filter((x) => !MAJOR_CONFLICTS.has(x.type)),
    };
  });

  const parts: DayPart[] = [];
  for (const te of events) {
    const hour = new Date(Math.max(te.event.start, dayFrom) + config.utcOffsetMinutes * 60_000).getUTCHours();
    const label = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : hour < 21 ? 'Evening' : 'Night';
    const last = parts[parts.length - 1];
    if (last?.label === label) last.events.push(te);
    else parts.push({ label, events: [te], from: Math.max(te.event.start, dayFrom) });
  }
  return parts;
}

/** Whether an event card contains items matching a timeline filter chip. */
export function matchesToneFilter(item: TimelineEvent, filter: ToneFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'evidence') return item.tone === 'evidence' || item.moments.length > 0;
  if (filter === 'inferred') return item.tone === 'inferred' || item.inferences.length > 0;
  return item.tone === 'conflict' || item.notes.length > 0;
}

/** Event counts per filter chip across a day's sections. */
export function countDayTones(parts: DayPart[]): Record<ToneFilter, number> {
  const counts: Record<ToneFilter, number> = { all: 0, evidence: 0, inferred: 0, conflict: 0 };
  for (const part of parts) {
    for (const item of part.events) {
      counts.all += 1;
      if (matchesToneFilter(item, 'evidence')) counts.evidence += 1;
      if (matchesToneFilter(item, 'inferred')) counts.inferred += 1;
      if (matchesToneFilter(item, 'conflict')) counts.conflict += 1;
    }
  }
  return counts;
}

/** Keep only events matching `filter`, dropping empty parts and tightening each part's start. */
export function filterDayParts(parts: DayPart[], filter: ToneFilter): DayPart[] {
  if (filter === 'all') return parts;
  const out: DayPart[] = [];
  for (const part of parts) {
    const events = part.events.filter((item) => matchesToneFilter(item, filter));
    if (!events.length) continue;
    out.push({
      ...part,
      from: Math.max(part.from, events[0]!.event.start),
      events,
    });
  }
  return out;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "Thursday, 26 November" in the user's local time. */
export function longDate(t: number, utcOffsetMinutes: number): string {
  const d = new Date(t + utcOffsetMinutes * 60_000);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Thu, 26 Nov". */
export function shortDate(t: number, utcOffsetMinutes: number): string {
  const d = new Date(t + utcOffsetMinutes * 60_000);
  return `${DAYS[d.getUTCDay()]!.slice(0, 3)}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]!.slice(0, 3)}`;
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function ago(t: number, now = Date.now()): string {
  const minutes = Math.round((now - t) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/**
 * What a screen reader says for an event row: its time, what it was and what to watch
 * for, instead of every line on the card. "08:33 to 09:12. Travel from Home to the
 * Canteen. Inferred. 1 conflict."
 */
export function eventSpokenLabel(item: TimelineEvent, tz: number, dayFrom: number): string {
  const { event } = item;
  const start = event.start < dayFrom ? 'Since the day before' : localClock(event.start, tz);
  const place = item.placeName && !event.title.includes(item.placeName) ? `, ${item.placeName}` : '';
  const problems = item.conflicts.length + item.notes.length;
  return [
    `${start} to ${localClock(event.end, tz)}`,
    `${event.title}${place}`,
    item.tone === 'inferred' ? 'Inferred' : null,
    problems ? `${problems} ${problems === 1 ? 'conflict' : 'conflicts'}` : null,
  ]
    .filter(Boolean)
    .join('. ');
}
