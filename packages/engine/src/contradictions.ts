import { indistinguishableM, placeName, planKeywords, type PlanMatch, type Relink } from "./events";
import { localClock, minutesBetween } from "./format";
import { distanceM } from "./geo";
import { keywords, placeMentions } from "./text";
import type { Contradiction, EngineConfig, LifeEvent, Observation } from "./types";

const MINUTE = 60_000;
/** Arriving more than this long after a planned start counts as late. */
const LATE_MS = 10 * MINUTE;
const LATENESS = /\b(running late|late|delayed|delay|pushed( back)?|starting (at|around|by)|started late|postponed by)\b/i;
const BURST_MS = 5 * MINUTE;

type Draft = Omit<Contradiction, "id">;

export interface ContradictionInputs {
  events: LifeEvent[];
  observations: Map<string, Observation>;
  planMatches: PlanMatch[];
  outlierFixIds: Set<string>;
  relinked: Map<string, Relink>;
  config: EngineConfig;
}

export function detectContradictions(inputs: ContradictionInputs): Contradiction[] {
  const drafts = [
    ...spatial(inputs),
    ...temporal(inputs),
    ...physical(inputs),
    ...provenance(inputs),
    ...existence(inputs),
  ];
  return drafts.map((d, i) => ({ ...d, id: `cx-${String(i + 1).padStart(2, "0")}` }));
}

/** Calendar names one place; location readings put the person somewhere else on the same site. */
function spatial({ planMatches, observations, outlierFixIds, config }: ContradictionInputs): Draft[] {
  const out: Draft[] = [];
  for (const m of planMatches) {
    const event = m.event;
    if (!event?.placeId || !m.planPlaceId || event.placeId === m.planPlaceId) continue;

    const attached = event.observationIds.map((id) => observations.get(id)!);
    // Readings already flagged as GPS noise are not evidence of where you were.
    const fixes = attached.filter((o) => o.source === "location" && !outlierFixIds.has(o.id));
    const mentions = (o: Observation, placeId: string) =>
      o.source !== "location" && placeMentions(o.text, config.places).some((x) => x.placeId === placeId && !x.negated);
    const textFor = attached.filter((o) => mentions(o, event.placeId!));
    // A note naming both places ("Hall B, not 204?") supports the actual place, not the plan.
    const textAgainst = attached.filter((o) => mentions(o, m.planPlaceId!) && !textFor.includes(o));

    const actual = config.places.find((p) => p.id === event.placeId)!;
    const planned = config.places.find((p) => p.id === m.planPlaceId)!;
    // Only claim a wrong room when the readings can actually tell the two places apart.
    const accuracies = fixes.map((f) => f.geo?.accuracyM ?? 30).sort((a, b) => a - b);
    const medianAcc = accuracies.length ? accuracies[Math.floor(accuracies.length / 2)]! : 30;
    if (fixes.length < 3 || distanceM(actual, planned) <= indistinguishableM(medianAcc)) continue;
    const apartM = Math.round(distanceM(actual, planned) / 10) * 10;
    const notes = textFor.length
      ? ` ${textFor.length === 1 ? "A note or message also mentions" : `${textFor.length} notes or messages also mention`} ${actual.name}.`
      : "";

    out.push({
      type: "spatial",
      eventId: event.id,
      summary: `Calendar says "${m.plan.meta.location}", but ${fixes.length} location readings place you at ${actual.name}, about ${apartM} m away.${notes}`,
      favouredIds: [...fixes.slice(0, 6).map((o) => o.id), ...textFor.map((o) => o.id)],
      disputedIds: [m.plan.id, ...textAgainst.map((o) => o.id)],
      reason: "Location readings and your own notes record where you actually were; a calendar entry only records the plan.",
    });
  }
  return out;
}

/**
 * The plan's start time disagrees with what happened. Needs positive evidence:
 *  - you arrived at the place more than 10 minutes after the planned start, or
 *  - a message or note around the start says it is late or delayed.
 * (No phone activity in the first minutes of a class is not evidence of a delay.)
 */
function temporal({ planMatches, observations, events, config }: ContradictionInputs): Draft[] {
  const out: Draft[] = [];
  const tz = config.utcOffsetMinutes;
  const texts = [...observations.values()].filter((o) => (o.source === "message" || o.source === "voice") && o.text);
  for (const m of planMatches) {
    const event = m.event;
    if (!event) continue;
    const planStart = m.plan.time.at;
    const title = String(m.plan.text);

    // Late only if even the earliest possible arrival (the last reading anywhere else) is after the start.
    const index = events.indexOf(event);
    const prev = index > 0 ? events[index - 1] : undefined;
    const cameFromElsewhere = !prev || prev.placeId !== event.placeId;
    const lastElsewhere = prev
      ? Math.max(...prev.observationIds.map((id) => observations.get(id)!).filter((o) => o.source === "location").map((o) => o.time.at), -Infinity)
      : -Infinity;
    const earliestArrival = Number.isFinite(lastElsewhere) ? Math.max(lastElsewhere, prev!.start) : event.start;
    const arrivedLate = cameFromElsewhere && earliestArrival - planStart > LATE_MS;

    const topic = new Set(planKeywords(m.plan));
    const saysLate = texts.find(
      (o) =>
        o.time.at >= planStart - 20 * MINUTE &&
        o.time.at <= planStart + 45 * MINUTE &&
        LATENESS.test(o.text!) &&
        (event.observationIds.includes(o.id) || keywords(o.text!).some((w) => topic.has(w))),
    );
    if (!arrivedLate && !saysLate) continue;

    const parts: string[] = [];
    if (arrivedLate) parts.push(`you arrived at ${placeName(config, event.placeId)} around ${localClock(event.start, tz)}, ${minutesBetween(planStart, event.start)} minutes later`);
    if (saysLate) parts.push(`a ${saysLate.source === "voice" ? "note" : "message"} at ${localClock(saysLate.time.at, tz)} says "${saysLate.text!.split("\n")[0]}"`);
    out.push({
      type: "temporal",
      eventId: event.id,
      summary: `Calendar says ${title} starts at ${localClock(planStart, tz)}, but ${parts.join(", and ")}. It probably started late.`,
      favouredIds: [...(arrivedLate ? event.observationIds.filter((id) => observations.get(id)?.source === "location").slice(0, 2) : []), ...(saysLate ? [saysLate.id] : [])],
      disputedIds: [m.plan.id],
      reason: "When you arrived, and what people wrote at the time, are observations; the calendar time is the plan.",
    });
  }
  return out;
}

/** Location readings that jumped somewhere implausible. */
function physical({ events, observations, outlierFixIds }: ContradictionInputs): Draft[] {
  const out: Draft[] = [];
  for (const event of events) {
    const flagged = event.observationIds.filter((id) => outlierFixIds.has(id));
    if (flagged.length === 0) continue;
    const accuracies = flagged.map((id) => observations.get(id)!.geo?.accuracyM ?? 0);
    out.push({
      type: "physical",
      eventId: event.id,
      summary: `${flagged.length} location reading${flagged.length > 1 ? "s" : ""} jumped away from where nearby readings agree you were, with poor accuracy (±${Math.max(...accuracies)} m). Ignored when placing you.`,
      favouredIds: event.observationIds.filter((id) => observations.get(id)?.source === "location" && !outlierFixIds.has(id)).slice(0, 4),
      disputedIds: flagged,
      reason: "Indoor GPS often bounces off walls; readings that disagree with their neighbours and report poor accuracy are treated as noise.",
    });
  }
  return out;
}

/** Media whose file time is when it arrived, not when it was taken. One entry per burst. */
function provenance({ events, observations, relinked, config }: ContradictionInputs): Draft[] {
  const all = [...observations.values()];
  const received = all.filter((o) => o.source === "photo" && o.time.clock === "received").sort((a, b) => a.time.at - b.time.at);
  const carrier = (o: Observation) => all.find((m) => m.source === "message" && m.meta.attachment === o.meta.fileName);

  const bursts: Observation[][] = [];
  for (const photo of received) {
    const last = bursts[bursts.length - 1];
    const prev = last?.[last.length - 1];
    if (prev && photo.time.at - prev.time.at <= BURST_MS && carrier(prev)?.meta.sender === carrier(photo)?.meta.sender) last!.push(photo);
    else bursts.push([photo]);
  }

  const tz = config.utcOffsetMinutes;
  return bursts.map((burst) => {
    const first = burst[0]!;
    const sender = carrier(first)?.meta.sender;
    const relink = relinked.get(first.id);
    const event = relink ? events.find((e) => e.id === relink.eventId) : events.find((e) => e.observationIds.includes(first.id));
    const what = burst.length === 1 ? String(first.meta.fileName) : `${burst.length} photos`;
    const placed = relink ? ` The caption suggests ${placeName(config, relink.placeId)}, so ${burst.length === 1 ? "it was" : "they were"} placed there.` : "";
    return {
      type: "provenance" as const,
      eventId: event?.id,
      summary: `${what} arrived over WhatsApp at ${localClock(first.time.at, tz)}${sender ? ` from ${sender}` : ""}. Without camera data, the file time is the arrival time, not when ${burst.length === 1 ? "it was" : "they were"} taken.${placed}`,
      favouredIds: [...burst.map((o) => carrier(o)?.id).filter((id): id is string => Boolean(id)), ...(relink ? [relink.captionId] : [])],
      disputedIds: burst.map((o) => o.id),
      reason: "Messaging apps strip camera metadata; a forwarded photo was taken at some point before it arrived.",
    };
  });
}

/** A plan with no sign it happened: cancelled, or the person was clearly somewhere else. */
function existence({ planMatches, events, config }: ContradictionInputs): Draft[] {
  const out: Draft[] = [];
  const tz = config.utcOffsetMinutes;
  for (const m of planMatches) {
    if (m.event) continue;
    const start = m.plan.time.at;
    const end = m.plan.time.end ?? start + 30 * MINUTE;
    const elsewhere = events.filter((e) => e.kind === "stay" && e.start < end && e.end > start && e.placeId !== m.planPlaceId);
    if (elsewhere.length === 0 && !m.cancelledBy) continue;

    const where = elsewhere.length ? `, but you were at ${placeName(config, elsewhere[0]!.placeId)}` : "";
    const cancel = m.cancelledBy ? `${where ? " and" : ","} a ${m.cancelledBy.source === "voice" ? "note" : "message"} says "${m.cancelledBy.text!.split("\n")[0]}"` : "";
    out.push({
      type: "existence",
      eventId: (elsewhere[0] ?? events.find((e) => start >= e.start && start < e.end))?.id,
      summary: `Calendar has ${m.plan.text} at ${m.plan.meta.location || "an unknown place"}, ${localClock(start, tz)}–${localClock(end, tz)}${where}${cancel}.`,
      favouredIds: [...(m.cancelledBy ? [m.cancelledBy.id] : []), ...elsewhere.flatMap((e) => e.observationIds.slice(0, 3))],
      disputedIds: [m.plan.id],
      reason: m.cancelledBy
        ? "A message saying it was cancelled, plus where you actually were, outweighs the calendar entry."
        : "Nothing on the phone shows the planned event happening, and location readings show you elsewhere.",
    });
  }
  return out;
}
