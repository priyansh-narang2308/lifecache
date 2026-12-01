import type { ParsedQuestion } from "./question";
import { builtinRelated, stem, type RelatedWords } from "./related";
import { keywords } from "./text";
import type { ExperienceGraph, LifeEvent, Observation } from "./types";

export interface Answer {
  question: ParsedQuestion;
  /**
   * answered: events match the question.
   * not-found: the time has data, but nothing about what was asked; `eventIds` is the whole window.
   * nothing-then: nothing was recorded in the time asked about.
   */
  status: "answered" | "not-found" | "nothing-then";
  /** The events the answer is about, in time order. */
  eventIds: string[];
}

/** A word in the event's title or its calendar plan counts three times a word found in its records. */
const HEADLINE_WEIGHT = 3;
const PLACE_WEIGHT = 3;
/** Named in the plan (lunch "with Rohan & Aditi") vs merely sending a message during the event. */
const PERSON_IN_PLAN = 2;
const PERSON_IN_CHAT = 1;
/** Keep events scoring at least this share of the best match, so one stray mention doesn't pull in a whole morning. */
const KEEP_SHARE = 0.5;
const PLAN_RULES = new Set(["calendar-entry", "plan-supported", "plan-unsupported", "plan-split"]);

/** Same word, or one a prefix of the other once both have 4+ letters ("photos" and "photo"). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  return a.startsWith(b) || b.startsWith(a) || stem(a) === stem(b);
}

export interface AnswerOptions {
  /**
   * Words related to a topic, so a question in other words still finds the event.
   * Defaults to the built-in groups; an app can add on-device embeddings.
   */
  related?: RelatedWords;
}

/** Words an event is described by: its headline (title, plan) and everything else. */
interface EventWords {
  headline: string[];
  body: string[];
  plans: string[];
}

/** Everyone the data can name: people in plan titles and message senders. */
export function knownPeople(graph: ExperienceGraph): string[] {
  const names = new Set<string>();
  for (const e of graph.events) for (const p of e.people) names.add(p);
  for (const o of graph.observations) {
    const sender = o.source === "message" && !o.meta.outgoing ? o.meta.sender : undefined;
    if (typeof sender === "string" && sender.trim()) names.add(sender.trim());
  }
  return [...names].sort();
}

/** Which events a parsed question is about. */
export function answerQuestion(graph: ExperienceGraph, question: ParsedQuestion, options: AnswerOptions = {}): Answer {
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const related = options.related ?? builtinRelated;
  const { window } = question;

  const inTime = graph.events.filter(
    (e) => (!window || (e.start < window.to && Math.max(e.end, e.start + 1) > window.from)) && !question.excludedPlaceIds.includes(e.placeId ?? ""),
  );
  if (inTime.length === 0) return { question, status: "nothing-then", eventIds: [] };

  const asksAbout = question.topics.length + question.placeIds.length + question.people.length > 0;
  if (!asksAbout) return { question, status: "answered", eventIds: inTime.map((e) => e.id) };

  const words = new Map(inTime.map((e) => [e.id, eventWords(e, graph, byId)]));
  // Related words come from the evidence's own vocabulary, once per topic.
  const vocabulary = [...new Set([...words.values()].flatMap((w) => [...w.headline, ...w.body]))];
  const relatedTo = new Map(question.topics.map((t) => [t, related(t, vocabulary)]));
  const scored = inTime.map((event) => ({ event, score: relevance(event, question, words.get(event.id)!, relatedTo, byId) }));
  const best = Math.max(...scored.map((s) => s.score));
  if (best === 0) return { question, status: "not-found", eventIds: inTime.map((e) => e.id) };

  return {
    question,
    status: "answered",
    eventIds: scored.filter((s) => s.score >= best * KEEP_SHARE && s.score > 0).map((s) => s.event.id),
  };
}

function eventWords(event: LifeEvent, graph: ExperienceGraph, byId: Map<string, Observation>): EventWords {
  const claims = graph.claims.filter((c) => c.eventId === event.id);
  const plans = claims.filter((c) => PLAN_RULES.has(c.rule)).map((c) => c.statement);
  const records = event.observationIds.map((id) => byId.get(id)).flatMap((o) => (o ? [o.text ?? "", o.label] : []));
  return {
    headline: keywords([event.title, ...plans].join(" ")),
    body: keywords([...claims.map((c) => c.statement), ...records].join(" ")),
    plans,
  };
}

function relevance(
  event: LifeEvent,
  q: ParsedQuestion,
  words: EventWords,
  relatedTo: Map<string, { word: string; weight: number }[]>,
  byId: Map<string, Observation>,
): number {
  const { headline, body, plans } = words;
  let score = 0;
  for (const topic of q.topics) {
    if (headline.some((w) => sameWord(w, topic))) score += HEADLINE_WEIGHT;
    else if (body.some((w) => sameWord(w, topic))) score += 1;
    else {
      // Not the word itself: the best related word, counted by how close it is.
      let best = 0;
      for (const { word, weight } of relatedTo.get(topic) ?? []) {
        if (headline.includes(word)) best = Math.max(best, HEADLINE_WEIGHT * weight);
        else if (body.includes(word)) best = Math.max(best, weight);
      }
      score += best;
    }
  }
  if (event.placeId && q.placeIds.includes(event.placeId)) score += PLACE_WEIGHT;
  for (const person of q.people) {
    const name = person.toLowerCase();
    const inPlan = event.people.some((p) => p.toLowerCase() === name) || plans.some((s) => s.toLowerCase().includes(name));
    const inChat = event.observationIds.some((id) => String(byId.get(id)?.meta.sender ?? "").toLowerCase() === name);
    score += inPlan ? PERSON_IN_PLAN : inChat ? PERSON_IN_CHAT : 0;
  }
  return score;
}
