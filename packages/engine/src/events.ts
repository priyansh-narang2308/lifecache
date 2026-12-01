import { CLOCK_RELIABILITY } from "./confidence";
import { localDate } from "./format";
import { distanceM } from "./geo";
import { keywords, placeMentions, resolvePlace } from "./text";
import type { EngineConfig, Episode, LifeEvent, Millis, Observation } from "./types";

const MINUTE = 60_000;
const ATTACH_TOLERANCE_MS = 30 * MINUTE;
/** A stay this close to a plan's named place is the same site (a wrong room, say); farther means somewhere else. */
const SAME_SITE_M = 600;
/** Messages from the same sender this close together are one burst (photos plus their caption). */
const BURST_MS = 5 * MINUTE;

const CANCELLED = /\b(cancel(l)?ed|cancelling|canceling|called off|postponed|skip(ping)?|not happening|can'?t make it)\b/i;
const ONLINE = /\b(zoom|google meet|meet\.google|teams|online|webex|https?:\/\/)/i;

export function placeName(config: EngineConfig, placeId: string | undefined): string {
  if (!placeId) return "an unnamed place";
  return config.places.find((p) => p.id === placeId)?.name ?? placeId;
}

/** Within this distance an unnamed stay is described by the named place it is near. */
const NEAR_M = 2_000;

/** "At Library", "Near Home" (somewhere unnamed, 400 m away), or "Somewhere you haven't named". */
function stayTitle(ep: Episode, config: EngineConfig): string {
  if (ep.placeId || !ep.center) return `At ${placeName(config, ep.placeId)}`;
  const nearest = config.places
    .map((p) => ({ p, d: distanceM(ep.center!, p) }))
    .sort((a, b) => a.d - b.d)[0];
  return nearest && nearest.d <= NEAR_M ? `Near ${nearest.p.name}` : "Somewhere you haven't named";
}

/** "from Home to Library", "to Home", "from Library", or undefined when neither end is named. */
export function travelRoute(ep: Episode, config: EngineConfig): string | undefined {
  const from = ep.fromPlaceId ? placeName(config, ep.fromPlaceId) : undefined;
  const to = ep.toPlaceId ? placeName(config, ep.toPlaceId) : undefined;
  if (from && to) return `from ${from} to ${to}`;
  if (to) return `to ${to}`;
  if (from) return `from ${from}`;
  return undefined;
}

/** "Travel from Home to Library", "Travel to Home", or "On the move". */
function travelTitle(ep: Episode, config: EngineConfig): string {
  const route = travelRoute(ep, config);
  return route ? `Travel ${route}` : "On the move";
}

/** One event per episode: stays become "At <place>", moves become travel. */
export function buildEvents(episodes: Episode[], config: EngineConfig): LifeEvent[] {
  return episodes.map((ep, i) => ({
    id: `ev-${String(i + 1).padStart(2, "0")}`,
    kind: ep.kind === "stay" ? "stay" : "commute",
    title:
      ep.kind === "stay"
        ? stayTitle(ep, config)
        : travelTitle(ep, config),
    start: ep.start,
    end: ep.end,
    placeId: ep.placeId,
    episodeId: ep.id,
    observationIds: [...ep.fixIds],
    people: [],
    confidence: ep.placeConfidence,
  }));
}

/** A forwarded photo moved to the place its caption names. */
export interface Relink {
  eventId: string;
  placeId: string;
  captionId: string;
}

/**
 * Attach every non-location, non-calendar observation to the event covering its
 * time, or the nearest event within 30 minutes.
 *
 * Exception: a forwarded photo (no camera data) whose caption names a place
 * ("Pics from the fort!") goes to the most recent visit to that place earlier
 * the same day, because its arrival time says nothing about when it was taken.
 */
export function attachObservations(
  events: LifeEvent[],
  observations: Observation[],
  config: EngineConfig,
): { orphans: Observation[]; relinked: Map<string, Relink> } {
  const orphans: Observation[] = [];
  const relinked = new Map<string, Relink>();
  const placed = new Set(events.flatMap((e) => e.observationIds));
  const messages = observations.filter((o) => o.source === "message");

  for (const o of observations) {
    if (o.source === "location" || o.source === "calendar" || placed.has(o.id)) continue;
    const t = o.time.at;

    if (o.source === "photo" && o.time.clock === "received") {
      const link = captionPlace(o, messages, events, config);
      if (link) {
        events.find((e) => e.id === link.eventId)!.observationIds.push(o.id);
        relinked.set(o.id, link);
        continue;
      }
    }

    let target = events.find((e) => t >= e.start && t < e.end);
    if (!target) {
      let best = Infinity;
      for (const e of events) {
        const d = t < e.start ? e.start - t : t - e.end;
        if (d < best && d <= ATTACH_TOLERANCE_MS) {
          best = d;
          target = e;
        }
      }
    }
    if (target) target.observationIds.push(o.id);
    else orphans.push(o);
  }
  return { orphans, relinked };
}

/** Records this close together, with nothing placing them, make one moment. */
const MOMENT_GAP_MS = 45 * MINUTE;

const MOMENT_NOUNS: Partial<Record<Observation["source"], [string, string]>> = {
  photo: ["a photo", "photos"],
  screenshot: ["a screenshot", "screenshots"],
  voice: ["a voice note", "voice notes"],
  message: ["a message", "messages"],
  document: ["a document", "documents"],
  usage: ["an app session", "app sessions"],
  notification: ["a notification", "notifications"],
};

/** "3 photos", "A voice note", "2 photos and a screenshot". */
export function momentTitle(records: Observation[]): string {
  const counts = new Map<Observation["source"], number>();
  for (const o of records) counts.set(o.source, (counts.get(o.source) ?? 0) + 1);
  const parts = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([source, n]) => {
      const [one, many] = MOMENT_NOUNS[source] ?? ["a record", "records"];
      return n === 1 ? one : `${n} ${many}`;
    });
  const phrase = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]!;
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

/**
 * Records no stay or journey covers (no location was recorded near them) still
 * happened: group the ones close in time into "moment" events, so a photo without
 * GPS on a day with no location log is shown rather than dropped.
 */
export function buildMoments(orphans: Observation[]): LifeEvent[] {
  const records = orphans.filter((o) => o.source !== "location" && o.source !== "calendar").sort((a, b) => a.time.at - b.time.at);
  const groups: Observation[][] = [];
  for (const o of records) {
    const group = groups[groups.length - 1];
    const lastEnd = group ? Math.max(...group.map((g) => g.time.end ?? g.time.at)) : -Infinity;
    if (group && o.time.at - lastEnd <= MOMENT_GAP_MS) group.push(o);
    else groups.push([o]);
  }
  return groups.map((group, i) => ({
    id: `mo-${String(i + 1).padStart(2, "0")}`,
    kind: "moment",
    title: momentTitle(group),
    start: group[0]!.time.at,
    end: Math.max(...group.map((o) => o.time.end ?? o.time.at)),
    observationIds: group.map((o) => o.id),
    people: [],
    confidence: Math.max(...group.map((o) => CLOCK_RELIABILITY[o.time.clock])),
  }));
}

/**
 * A calendar entry nothing matched, at a time no other event covers, still shows
 * on the timeline as what it is: a plan the phone neither confirms nor rules out.
 */
export function buildPlannedEvents(matches: PlanMatch[], events: LifeEvent[]): LifeEvent[] {
  return matches
    .filter((m) => {
      if (m.event) return false;
      const start = m.plan.time.at;
      const end = m.plan.time.end ?? start + 30 * MINUTE;
      return !events.some((e) => e.start < end && e.end > start);
    })
    .map((m, i) => ({
      id: `pl-${String(i + 1).padStart(2, "0")}`,
      kind: "planned",
      title: String(m.plan.text ?? "Calendar event"),
      start: m.plan.time.at,
      end: m.plan.time.end ?? m.plan.time.at + 30 * MINUTE,
      observationIds: [m.plan.id],
      people: peopleInTitle(String(m.plan.text ?? "")),
      // A plan alone says nothing about whether it happened.
      confidence: 0.5,
    }));
}

function captionPlace(photo: Observation, messages: Observation[], events: LifeEvent[], config: EngineConfig): Relink | undefined {
  const carrier = messages.find((m) => m.meta.attachment === photo.meta.fileName);
  if (!carrier) return undefined;
  const burst = messages.filter(
    (m) => m.meta.sender === carrier.meta.sender && Math.abs(m.time.at - carrier.time.at) <= BURST_MS && m.text,
  );
  const tz = config.utcOffsetMinutes;
  for (const caption of burst) {
    for (const mention of placeMentions(caption.text, config.places)) {
      if (mention.negated) continue;
      const visit = events
        .filter(
          (e) =>
            e.kind === "stay" &&
            e.placeId === mention.placeId &&
            e.end <= photo.time.at &&
            localDate(e.start, tz) === localDate(photo.time.at, tz),
        )
        .sort((a, b) => b.end - a.end)[0];
      if (visit) return { eventId: visit.id, placeId: mention.placeId, captionId: caption.id };
    }
  }
  return undefined;
}

export interface PlanMatch {
  plan: Observation;
  /** Place the calendar entry names, if it resolves to a known place. */
  planPlaceId?: string;
  /** True when the entry names a location we don't know (it can't be any known place). */
  unknownLocation: boolean;
  event?: LifeEvent;
  /** A message or note saying the plan was cancelled or skipped. */
  cancelledBy?: Observation;
  /** Minutes the plan overlaps the matched event. */
  overlapMin: number;
}

const overlap = (a0: Millis, a1: Millis, b0: Millis, b1: Millis) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Content words of a plan title that identify it (e.g. "hs101", "brunch"), ignoring names and filler. */
export function planKeywords(plan: Observation): string[] {
  return keywords(String(plan.text ?? "")).filter((w) => !["with", "night", "session", "meeting", "class"].includes(w));
}

/** Names after "with" in a plan title: "Lunch with Rohan & Aditi" → [Rohan, Aditi]. */
export function peopleInTitle(title: string): string[] {
  const m = /\bwith\s+(.+)$/i.exec(title);
  if (!m) return [];
  return m[1]!
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => /^[A-Z][a-z]+/.test(s));
}

/**
 * Match calendar entries (plans) to the stays they describe. A plan matches the
 * stay that overlaps it most, if that overlap covers at least 30% of the plan
 * or 15 minutes. A stay at the plan's named place gets a bonus, and a stay
 * elsewhere on the same site (within 600 m) can still match: that is how a
 * wrong room in the calendar becomes a visible contradiction instead of a
 * missed event.
 *
 * A plan never matches when:
 *  - it is at a different site (> 600 m away),
 *  - it names a location that isn't a known place (it happened somewhere else, if at all),
 *  - a message or note says it was cancelled or skipped.
 * Online plans (Zoom, Meet…) match on time alone.
 */
export function matchPlans(events: LifeEvent[], observations: Observation[], config: EngineConfig): PlanMatch[] {
  const plans = observations.filter((o) => o.source === "calendar");
  const texts = observations.filter((o) => (o.source === "message" || o.source === "voice") && o.text);
  const placeOf = (id?: string) => config.places.find((p) => p.id === id);

  return plans.map((plan) => {
    const start = plan.time.at;
    const end = plan.time.end ?? start + 30 * MINUTE;
    const location = String(plan.meta.location ?? "").trim();
    const online = ONLINE.test(location);
    const planPlaceId = online ? undefined : resolvePlace(location, config.places);
    const unknownLocation = !online && location !== "" && planPlaceId === undefined;

    const topic = new Set(planKeywords(plan));
    const cancelledBy = texts.find(
      (o) => o.time.at >= start - 18 * 60 * MINUTE && o.time.at <= end && CANCELLED.test(o.text!) && keywords(o.text!).some((w) => topic.has(w)),
    );

    let best: LifeEvent | undefined;
    let bestScore = 0;
    let bestOverlap = 0;
    if (!cancelledBy && !unknownLocation) {
      const planPlace = placeOf(planPlaceId);
      for (const e of events) {
        if (e.kind !== "stay") continue;
        const eventPlace = placeOf(e.placeId);
        if (planPlace && eventPlace && distanceM(planPlace, eventPlace) > SAME_SITE_M) continue;
        const o = overlap(start, end, e.start, e.end);
        if (o <= 0) continue;
        const score = o + (e.placeId && e.placeId === planPlaceId ? 30 * MINUTE : 0);
        if (score > bestScore) {
          best = e;
          bestScore = score;
          bestOverlap = o;
        }
      }
    }
    const matched = best && (bestOverlap >= 0.3 * (end - start) || bestOverlap >= 15 * MINUTE) ? best : undefined;
    if (matched) {
      matched.title = String(plan.text ?? matched.title);
      matched.people = [...new Set([...matched.people, ...peopleInTitle(String(plan.text ?? ""))])];
    }
    return { plan, planPlaceId, unknownLocation, event: matched, cancelledBy, overlapMin: bestOverlap / MINUTE };
  });
}

/** Two places closer than this can't be told apart by indoor GPS of the given accuracy. */
export function indistinguishableM(medianAccuracyM: number): number {
  return Math.max(80, 2 * medianAccuracyM);
}

function medianAccuracy(fixes: Observation[]): number {
  const acc = fixes.map((f) => f.geo?.accuracyM ?? 30).sort((a, b) => a - b);
  return acc.length ? acc[Math.floor(acc.length / 2)]! : 30;
}

/**
 * When two or more back-to-back plans land in the same stay (a lecture in Room 204,
 * then a lab 60 m away), location readings alone can't show the move. Split the
 * stay along the timetable: each part takes its plan's title, and its plan's room
 * if that room is too close to the decoded place for GPS to separate them.
 * Returns the new event list; plan matches are updated in place.
 */
export function splitStaysByPlans(
  events: LifeEvent[],
  matches: PlanMatch[],
  observations: Map<string, Observation>,
  config: EngineConfig,
): LifeEvent[] {
  const out: LifeEvent[] = [];
  for (const event of events) {
    const inside = matches.filter((m) => m.event === event).sort((a, b) => a.plan.time.at - b.plan.time.at);
    if (event.kind !== "stay" || inside.length < 2) {
      out.push(event);
      continue;
    }
    const cuts = inside.slice(1).map((m, i) => {
      const prevEnd = inside[i]!.plan.time.end ?? inside[i]!.plan.time.at;
      const cut = Math.round((prevEnd + m.plan.time.at) / 2);
      return Math.min(Math.max(cut, event.start + MINUTE), event.end - MINUTE);
    });
    const bounds = [event.start, ...cuts, event.end];
    const decoded = config.places.find((p) => p.id === event.placeId);
    inside.forEach((m, i) => {
      const start = bounds[i]!;
      const end = bounds[i + 1]!;
      const ids = event.observationIds.filter((id) => {
        const t = observations.get(id)!.time.at;
        return i === inside.length - 1 ? t >= start : t >= start && t < end;
      });
      const fixes = ids.map((id) => observations.get(id)!).filter((o) => o.source === "location");
      const planned = config.places.find((p) => p.id === m.planPlaceId);
      const tooClose = planned && decoded && distanceM(planned, decoded) <= indistinguishableM(medianAccuracy(fixes));
      const part: LifeEvent = {
        ...event,
        id: `${event.id}.${i + 1}`,
        title: String(m.plan.text ?? event.title),
        start,
        end,
        placeId: tooClose ? planned!.id : event.placeId,
        observationIds: ids,
        people: peopleInTitle(String(m.plan.text ?? "")),
        confidence: event.confidence * 0.85,
        splitFrom: event.id,
      };
      m.event = part;
      out.push(part);
    });
  }
  // Renumber so ids stay simple and ordered. `splitFrom` keeps the original stay's id as a group key.
  out.forEach((e, i) => {
    e.id = `ev-${String(i + 1).padStart(2, "0")}`;
  });
  return out;
}
