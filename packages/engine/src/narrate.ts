import type { Answer } from "./answer";
import { knownPeople } from "./answer";
import { placeName } from "./events";
import { localClock } from "./format";
import { placeMentions } from "./text";
import type { Claim, EngineConfig, ExperienceGraph, LifeEvent, Observation } from "./types";

const MINUTE = 60_000;
/** A time in a sentence must be this close to a time in the claims it cites. */
const TIME_TOLERANCE = 10 * MINUTE;
/** Wording that marks a sentence as a judgement rather than a record. */
const HEDGE = /\b(probably|likely|seems?|appears?|around|about|sometime|roughly|readings put|readings show)\b/i;
const MAX_EVENT_MOMENTS = 3;
const CLOCK = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
const MAX_DAY_SENTENCES = 10;

/** One sentence and the claims it rests on. */
export interface Sentence {
  text: string;
  claimIds: string[];
}

export interface Narration {
  sentences: Sentence[];
  /** template: written from the claims by rules. model: written by a language model and checked. */
  source: "template" | "model";
  /** Why a model's narration was rejected, when it was. */
  rejected?: string[];
}

export interface NarrationInput {
  answer: Answer;
  graph: ExperienceGraph;
  config: EngineConfig;
}

/** Writes sentences over the claims; returns undefined when it can't (no model, timeout). */
export type NarrationGenerator = (input: NarrationInput) => Sentence[] | undefined;

/**
 * Narrate an answer. A generator (an on-device model) may write the text, but
 * every sentence must pass the validator; otherwise the template narration is used.
 */
export function narrate(answer: Answer, graph: ExperienceGraph, config: EngineConfig, generate?: NarrationGenerator): Narration {
  const template = (rejected?: string[]): Narration => ({ sentences: templateNarration(answer, graph, config), source: "template", rejected });
  if (!generate) return template();
  let written: Sentence[] | undefined;
  try {
    written = generate({ answer, graph, config });
  } catch (e) {
    return template([`Generator failed: ${e instanceof Error ? e.message : String(e)}`]);
  }
  if (!written?.length) return template(["Generator returned nothing"]);
  const problems = validateNarration(written, graph, config);
  return problems.length ? template(problems) : { sentences: written, source: "model" };
}

/**
 * Check that every sentence is backed by the claims it cites. Returns the problems
 * found, empty when the narration is faithful. Quoted text is the user's own
 * records: it isn't checked as a statement, but it must come from the cited records.
 */
export function validateNarration(sentences: Sentence[], graph: ExperienceGraph, config: EngineConfig): string[] {
  const claimById = new Map(graph.claims.map((c) => [c.id, c]));
  const eventById = new Map(graph.events.map((e) => [e.id, e]));
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const people = knownPeople(graph);
  const problems: string[] = [];

  sentences.forEach((sentence, i) => {
    const where = `Sentence ${i + 1}`;
    if (!sentence.claimIds.length) {
      problems.push(`${where} cites no claims`);
      return;
    }
    const cited = sentence.claimIds.map((id) => claimById.get(id));
    const unknown = sentence.claimIds.filter((_, j) => !cited[j]);
    if (unknown.length) {
      problems.push(`${where} cites unknown claims: ${unknown.join(", ")}`);
      return;
    }
    const claims = cited as Claim[];
    const events = claims.map((c) => eventById.get(c.eventId)).filter((e): e is LifeEvent => Boolean(e));
    const statements = claims.map((c) => c.statement).join(" \n ");
    const text = withoutQuotes(sentence.text);

    // Quoted words must be found in the cited claims or the records behind them.
    const sources = normalise(
      [statements, ...claims.flatMap((c) => c.evidenceIds.map((id) => byId.get(id)?.text ?? ""))].join(" \n "),
    );
    for (const quoted of quotes(sentence.text)) {
      if (!sources.includes(normalise(quoted))) problems.push(`${where} quotes "${quoted}", which its cited records don't say`);
    }

    // Times must match the cited claims, their events, or a time written in the claims themselves
    // (an uncertain departure is stated as "sometime between 14:20 and 16:47").
    const anchors = [...claims.flatMap((c) => [c.at, c.end ?? c.at]), ...events.flatMap((e) => [e.start, e.end])].map((t) => clockMinutes(t, config));
    for (const m of statements.matchAll(CLOCK)) anchors.push(Number(m[1]) * 60 + Number(m[2]));
    for (const m of text.matchAll(CLOCK)) {
      const minutes = Number(m[1]) * 60 + Number(m[2]);
      const supported = anchors.some((t) => Math.abs(t - minutes) * MINUTE <= TIME_TOLERANCE);
      if (!supported) problems.push(`${where} says ${m[0]}, which none of its claims support`);
    }

    // Places must be where the cited claims happened, or named in them.
    for (const mention of placeMentions(text, config.places).filter((m) => !m.negated)) {
      const supported =
        events.some((e) => e.placeId === mention.placeId) || placeMentions(statements, config.places).some((m) => m.placeId === mention.placeId);
      if (!supported) problems.push(`${where} names ${placeName(config, mention.placeId)}, which its claims don't`);
    }

    // People must be named in the cited claims or their events.
    for (const person of people) {
      if (!new RegExp(`\\b${escape(person)}\\b`, "i").test(text)) continue;
      const supported = new RegExp(`\\b${escape(person)}\\b`, "i").test(statements) || events.some((e) => e.people.includes(person));
      if (!supported) problems.push(`${where} names ${person}, who its claims don't mention`);
    }

    // A sentence resting only on inferences must not read as a record.
    if (claims.every((c) => c.label === "inference") && !HEDGE.test(text)) {
      problems.push(`${where} states an inference as fact; it needs wording like "probably" or "around"`);
    }
  });
  return problems;
}

/** Sentences written from the claims by rules: always available, always faithful. */
export function templateNarration(answer: Answer, graph: ExperienceGraph, config: EngineConfig): Sentence[] {
  const events = answer.eventIds.map((id) => graph.events.find((e) => e.id === id)).filter((e): e is LifeEvent => Boolean(e));
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const ctx: Ctx = { graph, config, byId, tz: config.utcOffsetMinutes };
  if (events.length === 1) return eventStory(events[0]!, ctx);
  return events.flatMap((e) => eventSummary(e, ctx)).slice(0, MAX_DAY_SENTENCES);
}

type Ctx = { graph: ExperienceGraph; config: EngineConfig; byId: Map<string, Observation>; tz: number };

const clockMinutes = (t: number, config: EngineConfig) => {
  const d = new Date(t + config.utcOffsetMinutes * MINUTE);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Drop "quoted" and “quoted” text: it is the user's own records, not the narrator's claims. */
const withoutQuotes = (s: string) => s.replace(/"[^"]*"|“[^”]*”/g, '""');
/** The quoted passages in a sentence, without a trailing "…" (a quote may be cut short). */
const quotes = (s: string) =>
  [...s.matchAll(/"([^"]*)"|“([^”]*)”/g)].map((m) => (m[1] ?? m[2] ?? "").replace(/…$/, "").trim()).filter(Boolean);
/** Lower case, one kind of space and dash, so a quote matches its record despite typography. */
const normalise = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/\s+/g, " ");
const firstLine = (s: string | undefined, max = 70) => {
  const line = (s ?? "").split("\n")[0]!.trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
};
const sentence = (text: string, claims: (Claim | undefined)[]): Sentence[] => {
  const ids = claims.filter((c): c is Claim => Boolean(c)).map((c) => c.id);
  return ids.length ? [{ text, claimIds: ids }] : [];
};

function claimsOf(event: LifeEvent, ctx: Ctx) {
  const all = ctx.graph.claims.filter((c) => c.eventId === event.id).sort((a, b) => a.at - b.at);
  const rule = (r: string) => all.filter((c) => c.rule === r);
  const source = (c: Claim) => ctx.byId.get(c.evidenceIds[0] ?? "")?.source;
  return { all, rule, source, presence: all.find((c) => c.type === "presence" && c.rule !== "bridge-gap") };
}

/** The calendar-entry claim for a plan observation. */
const calendarClaim = (planId: string, ctx: Ctx) => ctx.graph.claims.find((c) => c.rule === "calendar-entry" && c.evidenceIds.includes(planId));

/** A detailed story of one event: where and when, what disagreed, a few moments, how it ended. */
function eventStory(event: LifeEvent, ctx: Ctx): Sentence[] {
  const { tz, config } = ctx;
  const c = claimsOf(event, ctx);
  const out: Sentence[] = [];
  const place = placeName(config, event.placeId);
  const span = `from ${localClock(event.start, tz)} to ${localClock(event.end, tz)}`;
  const supported = c.rule("plan-supported")[0];

  out.push(...unseenTrip(event, ctx));
  if (event.kind === "planned") {
    out.push(...plannedOnly(event, ctx));
  } else if (event.kind === "stay" && c.presence) {
    const during = supported ? `, during ${String(ctx.byId.get(supported.evidenceIds[0] ?? "")?.text ?? event.title)}` : "";
    const opener = c.presence.rule === "user-correction" ? `You said you were at ${place}` : `Location readings put you at ${place}`;
    out.push(...sentence(`${opener} ${span}${during}.`, [c.presence, supported]));
  } else {
    out.push(...movement(event, ctx));
  }

  out.push(...conflictSentences(event, ctx));

  out.push(...recorded(event, ctx));

  for (const gap of c.rule("bridge-gap")) {
    const minutes = Math.round(((gap.end ?? gap.at) - gap.at) / MINUTE);
    const busy = gap.evidenceIds.length > 2 ? ", but the phone was in use, so you probably stayed" : ", and you probably stayed";
    out.push(...sentence(`Location data stopped for ${minutes} minutes from ${localClock(gap.at, tz)}${busy}.`, [gap]));
  }

  const left = c.all.find((x) => x.type === "departure");
  if (left) {
    const range = /sometime between (\d{1,2}:\d{2}) and (\d{1,2}:\d{2})/.exec(left.statement);
    out.push(...sentence(range ? `You left sometime between ${range[1]} and ${range[2]}.` : `You left around ${localClock(left.at, tz)}.`, [left]));
  }
  return out;
}

/** The most telling things the phone recorded during an event, told in the order they happened. */
function recorded(event: LifeEvent, ctx: Ctx): Sentence[] {
  const { tz } = ctx;
  const c = claimsOf(event, ctx);
  const photos = c.rule("exif-capture");
  const moments: Sentence[] = [];
  if (photos.length === 1) moments.push(...sentence(`You took a photo at ${localClock(photos[0]!.at, tz)}.`, photos));
  if (photos.length > 1)
    moments.push(...sentence(`You took ${photos.length} photos between ${localClock(photos[0]!.at, tz)} and ${localClock(photos[photos.length - 1]!.at, tz)}.`, photos));
  for (const v of c.rule("recording-start"))
    moments.push(...sentence(`At ${localClock(v.at, tz)} you recorded a voice note: "${firstLine(ctx.byId.get(v.evidenceIds[0]!)?.text)}".`, [v]));
  for (const s of c.rule("screenshot-file"))
    moments.push(...sentence(`At ${localClock(s.at, tz)} you took a screenshot of "${firstLine(ctx.byId.get(s.evidenceIds[0]!)?.text, 50)}".`, [s]));
  for (const r of c.rule("received-media")) {
    const photo = ctx.byId.get(r.evidenceIds[0]!);
    const window = c.all.find((x) => (x.rule === "forwarded-capture-window" || x.rule === "caption-place") && x.evidenceIds[0] === photo?.id);
    const sender = photo?.meta.sender ? String(photo.meta.sender) : "Someone";
    moments.push(...sentence(`${sender} sent a photo at ${localClock(r.at, tz)}; it was taken earlier, and exactly when is unknown.`, [r, window]));
  }
  const claimAt = new Map(c.all.map((x) => [x.id, x.at]));
  return moments.slice(0, MAX_EVENT_MOMENTS).sort((a, b) => claimAt.get(a.claimIds[0]!)! - claimAt.get(b.claimIds[0]!)!);
}

/** One line per event for a whole day or several events, plus anything that went against the plan. */
function eventSummary(event: LifeEvent, ctx: Ctx): Sentence[] {
  const { tz, config } = ctx;
  const c = claimsOf(event, ctx);
  if (event.kind === "moment") return recorded(event, ctx).slice(0, 1);
  if (event.kind === "planned") return plannedOnly(event, ctx);
  if (event.kind !== "stay") return movement(event, ctx);
  if (!c.presence) return [];
  const supported = c.rule("plan-supported")[0];
  const during = supported ? `, during ${String(ctx.byId.get(supported.evidenceIds[0] ?? "")?.text ?? event.title)}` : "";
  return [
    ...unseenTrip(event, ctx),
    ...sentence(
      `From ${localClock(event.start, tz)} to ${localClock(event.end, tz)}, ${c.presence.rule === "user-correction" ? "you said you were" : "readings put you"} at ${placeName(config, event.placeId)}${during}.`,
      [c.presence, supported],
    ),
    ...conflictSentences(event, ctx, true),
  ];
}

/** A calendar entry with nothing on the phone around it: say what was planned, and that it is unconfirmed. */
function plannedOnly(event: LifeEvent, ctx: Ctx): Sentence[] {
  const { tz } = ctx;
  const c = claimsOf(event, ctx);
  const entry = c.rule("calendar-entry")[0];
  const unverified = c.rule("plan-unverified")[0];
  return sentence(
    `Your calendar had ${event.title} from ${localClock(event.start, tz)} to ${localClock(event.end, tz)}; nothing on the phone confirms or rules it out.`,
    [entry, unverified],
  );
}

function movement(event: LifeEvent, ctx: Ctx): Sentence[] {
  const { tz } = ctx;
  const c = claimsOf(event, ctx);
  const move = c.rule("move-segmentation")[0];
  if (!move) return [];
  const span = `between ${localClock(event.start, tz)} and ${localClock(event.end, tz)}`;
  const route = /^Travelled (.+)$/.exec(move.statement)?.[1];
  return sentence(route ? `You probably travelled ${route} ${span}.` : `You were probably on the move ${span}.`, [move]);
}

/** A journey nothing recorded (phone off or no signal); the engine attaches it to the stay it ended at. */
function unseenTrip(event: LifeEvent, ctx: Ctx): Sentence[] {
  const trip = claimsOf(event, ctx).rule("unseen-trip")[0];
  return trip ? sentence(`${trip.statement.replace(/;.*$/, "")}; nothing on the phone recorded the journey.`, [trip]) : [];
}

/** What disagreed with the plan, in the words of the records that disagreed. */
function conflictSentences(event: LifeEvent, ctx: Ctx, brief = false): Sentence[] {
  const { tz, config } = ctx;
  const c = claimsOf(event, ctx);
  const out: Sentence[] = [];
  for (const conflict of ctx.graph.contradictions.filter((x) => x.eventId === event.id)) {
    const plan = conflict.disputedIds.map((id) => ctx.byId.get(id)).find((o) => o?.source === "calendar");
    const planClaim = plan ? calendarClaim(plan.id, ctx) : undefined;

    // The user corrected LifeCache: tell it their way, citing their own answer.
    if (conflict.resolution?.verdict === "corrected") {
      if (conflict.type === "spatial" && conflict.resolution.previousPlaceId && c.presence?.rule === "user-correction") {
        out.push(
          ...sentence(
            `Location readings had pointed to ${placeName(config, conflict.resolution.previousPlaceId)}, but you corrected it to ${placeName(config, event.placeId)}.`,
            [c.presence],
          ),
        );
      } else {
        const own = ctx.graph.claims.find((x) => x.id === `cl-user-${conflict.id}`);
        if (own) out.push(...sentence(`${own.statement}.`, [own]));
      }
      continue;
    }
    const before = out.length;

    if (conflict.type === "spatial" && plan && c.presence) {
      out.push(
        ...sentence(
          `Your calendar said ${String(plan.meta.location)}, but the readings${brief ? "" : " and your own notes"} point to ${placeName(config, event.placeId)}.`,
          [planClaim, c.presence],
        ),
      );
    }
    if (conflict.type === "temporal" && plan && !brief) {
      const note = conflict.favouredIds.map((id) => ctx.byId.get(id)).find((o) => o && (o.source === "message" || o.source === "voice"));
      const noteClaim = note ? ctx.graph.claims.find((x) => x.evidenceIds[0] === note.id && x.label === "evidence") : undefined;
      if (note && noteClaim) {
        const who = note.source === "voice" ? "you said" : note.meta.outgoing ? "you wrote" : `${String(note.meta.sender)} wrote`;
        out.push(
          ...sentence(`It probably started late: at ${localClock(note.time.at, tz)} ${who} "${firstLine(note.text)}".`, [noteClaim, planClaim]),
        );
      }
    }
    if (conflict.type === "existence" && plan) {
      const unsupported = ctx.graph.claims.find((x) => x.rule === "plan-unsupported" && x.counterEvidenceIds.includes(plan.id));
      const elsewhere = event.placeId && event.placeId !== resolvedPlanPlace(plan, config) ? `: you were at ${placeName(config, event.placeId)}` : "";
      const cancelled = unsupported && /cancelled|skipped/.test(unsupported.statement) ? `${elsewhere ? ", and" : ":"} a message says it was cancelled or skipped` : "";
      out.push(
        ...sentence(
          `${String(plan.text)} was on your calendar at ${localClock(plan.time.at, tz)}, but it probably didn't happen${elsewhere}${cancelled}.`,
          [planClaim, unsupported, c.presence],
        ),
      );
    }
    // Confirmed by the user: say so on the sentence that told the conflict.
    if (conflict.resolution?.verdict === "confirmed" && out.length > before) {
      const last = out[out.length - 1]!;
      last.text = `${last.text} You confirmed this.`;
    }
  }
  return out;
}

function resolvedPlanPlace(plan: Observation, config: EngineConfig): string | undefined {
  return placeMentions(String(plan.meta.location ?? ""), config.places).find((m) => !m.negated)?.placeId;
}
