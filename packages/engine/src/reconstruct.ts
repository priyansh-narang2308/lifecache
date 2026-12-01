import { calibrate } from "./calibration";
import { buildClaims } from "./claims";
import { findOutlierFixes } from "./clean";
import { combine } from "./confidence";
import { detectContradictions } from "./contradictions";
import { applyCorrections } from "./corrections";
import { attachObservations, buildEvents, buildMoments, buildPlannedEvents, matchPlans, splitStaysByPlans } from "./events";
import { segment } from "./segment";
import type { Correction, EngineConfig, ExperienceGraph, Observation } from "./types";

/**
 * Reconstruct an experience graph from raw observations.
 * Deterministic: the same observations and config always give the same graph.
 */
export interface ReconstructOptions {
  /** Apply fitted confidence calibration (default true). The benchmark turns it off to fit it. */
  calibrate?: boolean;
  /** The user's answers to contradictions; applied after detection so they change the result. */
  corrections?: Correction[];
}

export function reconstruct(
  input: Observation[],
  config: EngineConfig,
  options: ReconstructOptions = {},
): ExperienceGraph {
  const observations = [...input].sort(
    (a, b) => a.time.at - b.time.at || a.id.localeCompare(b.id),
  );
  const byId = new Map(observations.map((o) => [o.id, o]));

  // ③ Clean: flag implausible location readings.
  const fixes = observations.filter((o) => o.source === "location" && o.geo);
  const outlierFixIds = findOutlierFixes(fixes);

  // ④ Segment into stays and moves. Geotagged camera photos count as location
  //    readings too: they are often the only signal when the location log has a gap.
  const geotaggedPhotos = observations.filter((o) => o.source === "photo" && o.geo && o.time.clock === "exif");
  const { episodes } = segment(
    [...fixes.filter((f) => !outlierFixIds.has(f.id)), ...geotaggedPhotos],
    config.places,
  );

  // ⑤–⑥ Events, attached observations, calendar plans, moments.
  const stays = buildEvents(episodes, config);
  for (const id of outlierFixIds) {
    const t = byId.get(id)!.time.at;
    stays.find((e) => t >= e.start && t < e.end)?.observationIds.push(id);
  }
  const { orphans, relinked } = attachObservations(stays, observations, config);
  const planMatches = matchPlans(stays, observations, config);
  // Records nothing placed (no location near them) become moments instead of being dropped,
  // and plans at times nothing else covers become planned events.
  const placed = [...splitStaysByPlans(stays, planMatches, byId, config), ...buildMoments(orphans)];
  const events = [...placed, ...buildPlannedEvents(planMatches, placed)].sort(
    (a, b) => a.start - b.start || a.id.localeCompare(b.id),
  );
  // Event ids change when stays are split; point relinked photos at their final event.
  for (const [photoId, link] of relinked) {
    link.eventId = events.find((e) => e.observationIds.includes(photoId))?.id ?? link.eventId;
  }

  // ⑦–⑨ Claims (evidence vs inference, including missing-event inference) and contradictions.
  const rawClaims = buildClaims({
    events,
    episodes,
    observations: byId,
    planMatches,
    outlierFixIds,
    relinked,
    config,
  });
  let claims =
    options.calibrate === false
      ? rawClaims
      : rawClaims.map((c) => ({ ...c, confidence: calibrate(c.rule, c.confidence) }));
  const contradictions = detectContradictions({
    events,
    observations: byId,
    planMatches,
    outlierFixIds,
    relinked,
    config,
  });

  // ⑨b The user's answers: resolve contradictions and, where they corrected LifeCache, change the graph.
  if (options.corrections?.length) {
    const graph = { events, claims, contradictions };
    applyCorrections(options.corrections, graph, byId, config);
    claims = graph.claims.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  }

  // ⑩ Event confidence: its presence/activity claims, lowered by contradictions it is part of.
  for (const event of events) {
    const own = claims.filter(
      (c) =>
        c.eventId === event.id &&
        (c.type === "presence" || c.type === "activity") &&
        c.rule !== "bridge-gap",
    );
    const base = own.length
      ? Math.max(...own.map((c) => c.confidence))
      : event.confidence;
    const conflicts = contradictions.filter(
      (c) =>
        c.eventId === event.id &&
        !c.resolution &&
        (c.type === "spatial" || c.type === "temporal"),
    ).length;
    event.confidence = combine(base, [], conflicts ? [0.6] : []);
  }

  return {
    observations,
    episodes,
    events,
    claims,
    contradictions,
    outlierFixIds: [...outlierFixIds],
  };
}
