import { ai } from '@/modules/lifecache-ai';
import {
  answerQuestion,
  builtinRelated,
  combineRelated,
  knownPeople,
  parseQuestion,
  type Answer,
  type EngineConfig,
  type ExperienceGraph,
  type QuestionContext,
  type RelatedWords,
  type Source,
} from '@lifecache/engine';

const DAY = 86_400_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Kinds of evidence that say the most about what happened; location and app sessions are background. */
const TELLING: Source[] = ['photo', 'voice', 'screenshot', 'document', 'message', 'calendar'];

export function questionContext(
  graph: ExperienceGraph,
  config: EngineConfig,
  now: number
): QuestionContext {
  return {
    now,
    utcOffsetMinutes: config.utcOffsetMinutes,
    places: config.places,
    people: knownPeople(graph),
  };
}

/**
 * Words related to a question's topic: the built-in everyday groups everywhere, plus
 * Apple's on-device word embeddings where the native module has them (iPhone builds).
 */
const relatedWords: RelatedWords = ai?.related
  ? combineRelated(builtinRelated, (topic, vocabulary) => ai!.related!(topic, vocabulary))
  : builtinRelated;

export function ask(
  graph: ExperienceGraph,
  config: EngineConfig,
  now: number,
  text: string
): Answer {
  return answerQuestion(graph, parseQuestion(text, questionContext(graph, config, now)), {
    related: relatedWords,
  });
}

/** How someone would name a past day relative to now: "yesterday", "last Thursday", "on 26 Nov". */
export function dayPhrase(t: number, now: number, utcOffsetMinutes: number): string {
  const tz = utcOffsetMinutes * 60_000;
  const day = (x: number) => Math.floor((x + tz) / DAY);
  const ago = day(now) - day(t);
  const local = new Date(t + tz);
  if (ago === 0) return 'today';
  if (ago === 1) return 'yesterday';
  if (ago > 1 && ago <= 7) return `last ${WEEKDAYS[local.getUTCDay()]}`;
  return `on ${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}`;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * Questions this data can actually answer, written the way a person would ask
 * them. Each is checked against the engine before it is offered.
 */
export function suggestions(
  graph: ExperienceGraph,
  config: EngineConfig,
  now: number,
  limit = 4
): string[] {
  // About the most recent day with anything on it.
  const latest = graph.events[graph.events.length - 1];
  if (!latest) return [];
  const when = dayPhrase(latest.start, now, config.utcOffsetMinutes);
  const candidates: string[] = [];

  // The day's main planned event, as the brief puts it: "My presentation last Thursday".
  const planned = graph.claims.find((c) => c.rule === 'plan-supported');
  const plannedTitle = planned
    ? graph.events.find((e) => e.id === planned.eventId)?.title
    : undefined;
  if (plannedTitle) candidates.push(`My ${plannedTitle.split(/\s+/).pop()!.toLowerCase()} ${when}`);

  candidates.push(`Where was I ${when} afternoon?`);

  // A plan the data says didn't happen.
  const skipped = graph.contradictions.find((c) => c.type === 'existence');
  const skippedPlan = graph.observations.find((o) => o.id === skipped?.disputedIds[0])?.text;
  if (skippedPlan) candidates.push(`Did ${lowerFirst(skippedPlan)} happen?`);

  candidates.push(`What did I do ${when}?`);

  return [...new Set(candidates)]
    .filter((q) => ask(graph, config, now, q).status === 'answered')
    .slice(0, limit);
}

/** What an answer was built from: counts by source, most telling first. */
export function answerSources(
  graph: ExperienceGraph,
  eventIds: string[]
): { source: Source; count: number }[] {
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  // The events' own records, plus any record their claims rest on (a calendar plan, the message that cancelled it).
  const events = new Set(eventIds);
  const ids = new Set([
    ...eventIds.flatMap((id) => graph.events.find((e) => e.id === id)?.observationIds ?? []),
    ...graph.claims
      .filter((c) => events.has(c.eventId))
      .flatMap((c) => [...c.evidenceIds, ...c.counterEvidenceIds]),
  ]);
  const counts = new Map<Source, number>();
  for (const id of ids) {
    const o = byId.get(id);
    if (o) counts.set(o.source, (counts.get(o.source) ?? 0) + 1);
  }
  const rank = (s: Source) => (TELLING.includes(s) ? TELLING.indexOf(s) : TELLING.length);
  return [...counts.entries()]
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => rank(a.source) - rank(b.source));
}
