import { placeName } from "./events";
import { localClock } from "./format";
import { resolvePlace } from "./text";
import type { Claim, Contradiction, Correction, EngineConfig, LifeEvent, Observation } from "./types";

/** A user's answer is trusted above any record: they were there. */
const USER_CONFIDENCE = 0.99;

/**
 * The key a user's answer is stored under: the contradiction type plus the records
 * it disputes. Stable across rebuilds of the same data, unlike contradiction ids.
 */
export function conflictKey(c: Pick<Contradiction, "type" | "disputedIds">): string {
  return `${c.type}:${[...c.disputedIds].sort().join("+")}`;
}

/**
 * Apply the user's answers to a freshly reconstructed graph (mutates it).
 *  - confirmed: the contradiction is resolved the way LifeCache chose.
 *  - corrected: the user's side wins. A corrected place moves the event; every
 *    correction adds a claim in the user's words, labelled as their own evidence.
 * Answers whose contradiction no longer exists (the data changed) are ignored.
 */
export function applyCorrections(
  corrections: Correction[],
  graph: { events: LifeEvent[]; claims: Claim[]; contradictions: Contradiction[] },
  observations: Map<string, Observation>,
  config: EngineConfig,
): void {
  const byKey = new Map(corrections.map((c) => [c.key, c]));
  const tz = config.utcOffsetMinutes;

  for (const contradiction of graph.contradictions) {
    const answer = byKey.get(conflictKey(contradiction));
    if (!answer) continue;
    contradiction.resolution = { verdict: answer.verdict, at: answer.at };
    if (answer.verdict === "confirmed") continue;

    const event = graph.events.find((e) => e.id === contradiction.eventId);
    if (!event) continue;
    const plan = contradiction.disputedIds.map((id) => observations.get(id)).find((o) => o?.source === "calendar");
    const said = (statement: string, at: number, evidenceIds: string[]): Claim => ({
      id: `cl-user-${contradiction.id}`,
      eventId: event.id,
      type: "action",
      statement,
      at,
      label: "evidence",
      rule: "user-correction",
      evidenceIds,
      counterEvidenceIds: contradiction.favouredIds,
      confidence: USER_CONFIDENCE,
    });

    switch (contradiction.type) {
      case "spatial": {
        const plannedId = resolvePlace(String(plan?.meta.location ?? ""), config.places);
        if (!plan || !plannedId || plannedId === event.placeId) break;
        const before = placeName(config, event.placeId);
        const after = placeName(config, plannedId);
        contradiction.resolution.previousPlaceId = event.placeId;
        movePlace(event, graph.claims, before, after, plannedId);
        // The place claim becomes the user's: same span, now resting on their answer and the plan.
        const presence = graph.claims.find((c) => c.eventId === event.id && c.type === "presence" && c.rule === "place-model");
        const claim = said(`At ${after} (you corrected this; location readings pointed to ${before})`, event.start, [plan.id]);
        if (presence) Object.assign(presence, { ...claim, type: "presence", id: presence.id, end: event.end, counterEvidenceIds: presence.evidenceIds });
        else graph.claims.push({ ...claim, type: "presence", end: event.end });
        break;
      }
      case "temporal":
        if (plan) graph.claims.push(said(`You said it started at ${localClock(plan.time.at, tz)}, as planned`, plan.time.at, [plan.id]));
        break;
      case "existence":
        if (plan) {
          // Drop the inference that it didn't happen; the user says it did.
          graph.claims = graph.claims.filter((c) => !(c.rule === "plan-unsupported" && c.counterEvidenceIds.includes(plan.id)));
          graph.claims.push({ ...said(`You said ${String(plan.text)} did happen`, plan.time.at, [plan.id]), type: "plan", counterEvidenceIds: [] });
        }
        break;
      case "physical":
        graph.claims.push(said("You said you did leave when the location reading jumped", event.start, contradiction.disputedIds));
        break;
      case "provenance": {
        const first = contradiction.disputedIds.map((id) => observations.get(id)).find(Boolean);
        if (first) graph.claims.push(said(`You said the photo was taken at ${localClock(first.time.at, tz)}, when it arrived`, first.time.at, contradiction.disputedIds));
        break;
      }
    }
  }
}

/**
 * Move an event to another place, renaming it in the title and in LifeCache's own
 * inferences ("Arrived at…"). Evidence is never reworded: it quotes the user's records.
 */
function movePlace(event: LifeEvent, claims: Claim[], before: string, after: string, placeId: string): void {
  event.placeId = placeId;
  if (event.title === `At ${before}`) event.title = `At ${after}`;
  for (const c of claims) {
    if (c.eventId === event.id && c.label === "inference") c.statement = c.statement.split(before).join(after);
  }
}
