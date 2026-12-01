import { CLOCK_RELIABILITY, combine } from "./confidence";
import { placeName, travelRoute, type PlanMatch, type Relink } from "./events";
import { localClock } from "./format";
import { boundaryWindowMs } from "./segment";
import { distanceM } from "./geo";
import { keywords } from "./text";
import type {
  Claim,
  EngineConfig,
  Episode,
  LifeEvent,
  Millis,
  Observation,
} from "./types";

const MINUTE = 60_000;
type Draft = Omit<Claim, "id">;

const quote = (text: string | undefined, max = 60) => {
  if (!text) return "";
  const line = text.split("\n")[0]!.trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/**
 * "8 location readings and 1 geotagged photo". Geotagged photos are position
 * fixes too, but are named as photos so the count matches what the user sees.
 */
function positionCount(ids: string[], observations: Map<string, Observation>): string {
  const photos = ids.filter((id) => observations.get(id)?.source === "photo").length;
  const readings = ids.length - photos;
  const parts = [
    ...(readings ? [`${readings} location reading${readings === 1 ? "" : "s"}`] : []),
    ...(photos ? [`${photos} geotagged photo${photos === 1 ? "" : "s"}`] : []),
  ];
  return parts.join(" and ");
}

/** Claims a single observation supports on its own. */
function actionClaims(
  o: Observation,
  eventId: string,
  config: EngineConfig,
  relink?: Relink,
  caption?: Observation,
): Draft[] {
  const base = {
    eventId,
    evidenceIds: [o.id],
    counterEvidenceIds: [] as string[],
  };
  switch (o.source) {
    case "photo": {
      if (o.time.clock === "received") {
        const from = o.meta.sender ? ` from ${o.meta.sender}` : "";
        return [
          {
            ...base,
            type: "action",
            statement: `Received a photo${from} at ${localClock(o.time.at, config.utcOffsetMinutes)}`,
            at: o.time.at,
            label: "evidence",
            rule: "received-media",
            confidence: CLOCK_RELIABILITY["message-sent"],
          },
          relink && caption
            ? {
                ...base,
                evidenceIds: [o.id, caption.id],
                type: "action",
                statement: `That photo was probably taken here at ${placeName(config, relink.placeId)}: the caption says "${quote(caption.text)}"`,
                at: o.time.at,
                label: "inference",
                rule: "caption-place",
                confidence: 0.75,
              }
            : {
                ...base,
                type: "action",
                statement: `That photo was taken some time before ${localClock(o.time.at, config.utcOffsetMinutes)}; its file time is when it arrived, not when it was taken`,
                at: o.time.at,
                label: "inference",
                rule: "forwarded-capture-window",
                confidence: 0.6,
              },
        ];
      }
      const where = o.geo ? "" : " (no location in the photo)";
      return [
        {
          ...base,
          type: "action",
          statement: `Took a photo${where}`,
          at: o.time.at,
          label: o.time.clock === "exif" ? "evidence" : "inference",
          rule: o.time.clock === "exif" ? "exif-capture" : "file-time",
          confidence: CLOCK_RELIABILITY[o.time.clock],
        },
      ];
    }
    case "screenshot":
      return [
        {
          ...base,
          type: "action",
          statement: `Took a screenshot${o.text ? `: "${quote(o.text)}"` : ""}`,
          at: o.time.at,
          label: "evidence",
          rule: "screenshot-file",
          confidence: 0.95,
        },
      ];
    case "voice":
      return [
        {
          ...base,
          type: "action",
          statement: `Recorded a voice note${o.text ? `: "${quote(o.text, 80)}"` : ""}`,
          at: o.time.at,
          label: "evidence",
          rule: "recording-start",
          confidence: CLOCK_RELIABILITY["system-event"],
        },
      ];
    case "message": {
      const chat = String(o.meta.chat ?? "a chat");
      const statement = o.meta.outgoing
        ? o.meta.attachment
          ? `Shared ${o.meta.attachment} in ${chat}`
          : `Messaged ${chat}: "${quote(o.text)}"`
        : o.meta.attachment
          ? `${o.meta.sender} sent ${o.meta.attachment}`
          : `${o.meta.sender} messaged: "${quote(o.text)}"`;
      return [
        {
          ...base,
          type: "action",
          statement,
          at: o.time.at,
          label: "evidence",
          rule: "message-timestamp",
          confidence: CLOCK_RELIABILITY["message-sent"],
        },
      ];
    }
    case "usage":
      return [
        {
          ...base,
          type: "action",
          statement: `Used ${o.meta.app ?? o.label}`,
          at: o.time.at,
          end: o.time.end,
          label: "evidence",
          rule: "usage-event",
          confidence: CLOCK_RELIABILITY["system-event"],
        },
      ];
    case "document":
      return [
        {
          ...base,
          type: "action",
          statement: `Last edited ${o.meta.title ?? o.label}`,
          at: o.time.at,
          label: "evidence",
          rule: "file-modified",
          confidence: CLOCK_RELIABILITY["file-mtime"],
        },
      ];
    case "notification":
      return [
        {
          ...base,
          type: "action",
          statement: `${o.meta.app ?? "An app"} notified you${o.meta.title ? `: "${quote(String(o.meta.title))}"` : ""}`,
          at: o.time.at,
          label: "evidence",
          rule: "notification-posted",
          confidence: CLOCK_RELIABILITY["system-event"],
        },
      ];
    default:
      return [];
  }
}

export interface ClaimInputs {
  events: LifeEvent[];
  episodes: Episode[];
  observations: Map<string, Observation>;
  planMatches: PlanMatch[];
  outlierFixIds: Set<string>;
  relinked: Map<string, Relink>;
  config: EngineConfig;
}

/** Stays this far apart with no recorded journey between them get an inferred trip. */
const UNSEEN_TRIP_M = 1_000;

export function buildClaims({
  events,
  episodes,
  observations,
  planMatches,
  outlierFixIds,
  relinked,
  config,
}: ClaimInputs): Claim[] {
  const drafts: Draft[] = [];
  const episodeById = new Map(episodes.map((ep) => [ep.id, ep]));
  const fixTimes = (ep: Episode) =>
    ep.fixIds.map((id) => observations.get(id)!.time.at);

  events.forEach((event, index) => {
    const ep = event.episodeId ? episodeById.get(event.episodeId) : undefined;
    const goodFixes = (ep?.fixIds ?? []).filter((id) => !outlierFixIds.has(id));

    if (ep?.kind === "stay") {
      const prevEvent = events[index - 1];
      const nextEvent = events[index + 1];
      const firstPart = !event.splitFrom || prevEvent?.splitFrom !== event.splitFrom;
      const lastPart = !event.splitFrom || nextEvent?.splitFrom !== event.splitFrom;
      const ownFixes = event.splitFrom ? goodFixes.filter((id) => event.observationIds.includes(id)) : goodFixes;
      const fromTimetable = event.splitFrom !== undefined && event.placeId !== ep.placeId;
      const plan = planMatches.find((m) => m.event === event)?.plan;
      const name = placeName(config, event.placeId);

      drafts.push({
        eventId: event.id,
        type: "presence",
        statement: fromTimetable
          ? `At ${name} (from your timetable: location readings can't separate rooms this close)`
          : `At ${name} (${positionCount(ownFixes, observations)})`,
        at: event.start,
        end: event.end,
        label: "inference",
        rule: fromTimetable ? "plan-split" : "place-model",
        evidenceIds: fromTimetable && plan ? [plan.id, ...ownFixes] : ownFixes,
        counterEvidenceIds: [],
        confidence: fromTimetable ? 0.7 : Math.min(0.99, Math.max(0.5, ep.placeConfidence)),
      });

      const times = fixTimes(ep);
      const prevEp = index > 0 ? episodeById.get(prevEvent!.episodeId ?? "") : undefined;
      const nextEp = index < events.length - 1 ? episodeById.get(nextEvent!.episodeId ?? "") : undefined;
      if (!firstPart && plan) {
        drafts.push({
          eventId: event.id,
          type: "arrival",
          statement: `Moved to ${name} around ${localClock(event.start, config.utcOffsetMinutes)} (from your timetable)`,
          at: event.start,
          label: "inference",
          rule: "plan-split",
          evidenceIds: [plan.id],
          counterEvidenceIds: [],
          confidence: 0.6,
        });
      } else if (prevEp && prevEp !== ep && times[0]! - Math.max(...fixTimes(prevEp)) <= boundaryWindowMs(prevEp, ep)) {
        const window = { from: Math.max(...fixTimes(prevEp)), to: times[0]! };
        drafts.push(boundaryClaim(event.id, "arrival", `Arrived at ${name}`, event.start, window, [ep.fixIds[0]!], config));
        const from = config.places.find((p) => p.id === prevEp.placeId);
        const to = config.places.find((p) => p.id === ep.placeId);
        if (prevEp.kind === "stay" && from && to && distanceM(from, to) > UNSEEN_TRIP_M) {
          const tz = config.utcOffsetMinutes;
          drafts.push({
            eventId: event.id,
            type: "activity",
            statement: `Travelled from ${from.name} to ${to.name} sometime between ${localClock(window.from, tz)} and ${localClock(window.to, tz)}; nothing was recorded on the way (phone off or no signal)`,
            at: window.from,
            end: window.to,
            label: "inference",
            rule: "unseen-trip",
            evidenceIds: [prevEp.fixIds[prevEp.fixIds.length - 1]!, ep.fixIds[0]!],
            counterEvidenceIds: [],
            confidence: 0.9,
          });
        }
      }
      if (lastPart && nextEp && nextEp !== ep && Math.min(...fixTimes(nextEp)) - times[times.length - 1]! <= boundaryWindowMs(ep, nextEp)) {
        const window = { from: times[times.length - 1]!, to: Math.min(...fixTimes(nextEp)) };
        drafts.push(boundaryClaim(event.id, "departure", `Left ${name}`, event.end, window, [ep.fixIds[ep.fixIds.length - 1]!], config));
      }

      for (const gap of ep.bridgedGaps) {
        if (gap.end > event.start && gap.start < event.end) drafts.push(bridgeGapClaim(event, ep, gap, observations, config));
      }
    } else if (ep?.kind === "move") {
      const route = travelRoute(ep, config);
      drafts.push({
        eventId: event.id,
        type: "activity",
        statement: route ? `Travelled ${route}` : "Was on the move",
        at: event.start,
        end: event.end,
        label: "inference",
        rule: "move-segmentation",
        evidenceIds: goodFixes,
        counterEvidenceIds: [],
        confidence: Math.min(0.95, Math.max(0.5, ep.placeConfidence)),
      });
    }

    for (const id of event.observationIds) {
      const o = observations.get(id);
      if (!o || o.source === "location") continue;
      const relink = relinked.get(o.id);
      drafts.push(...actionClaims(o, event.id, config, relink, relink ? observations.get(relink.captionId) : undefined));
    }
  });

  for (const match of planMatches)
    drafts.push(...planClaims(match, events, observations, config));

  drafts.sort((a, b) => a.at - b.at);
  return drafts.map((d, i) => ({
    ...d,
    id: `cl-${String(i + 1).padStart(3, "0")}`,
  }));
}

/**
 * An arrival or departure sits somewhere between the last reading at one place
 * and the first reading at the next. The wider that window, the less certain the
 * moment; wide windows are stated as a range instead of a single time.
 */
function boundaryClaim(
  eventId: string,
  type: "arrival" | "departure",
  statement: string,
  at: Millis,
  window: { from: Millis; to: Millis },
  evidenceIds: string[],
  config: EngineConfig,
): Draft {
  const uncertaintyMin = (window.to - window.from) / 2 / MINUTE;
  const confidence = uncertaintyMin <= 3 ? 0.9 : uncertaintyMin <= 8 ? 0.75 : uncertaintyMin <= 15 ? 0.6 : 0.45;
  const tz = config.utcOffsetMinutes;
  const range = uncertaintyMin > 8 ? ` sometime between ${localClock(window.from, tz)} and ${localClock(window.to, tz)}` : "";
  return {
    eventId,
    type,
    statement: statement + range,
    at,
    label: "inference",
    rule: "stay-boundary",
    evidenceIds,
    counterEvidenceIds: [],
    confidence,
  };
}

/**
 * No location fixes for a while, but the stays on both sides of the gap are at
 * the same place: infer the person stayed. Confidence decays with gap length
 * and rises with phone activity during the gap (they were busy, not travelling).
 */
function bridgeGapClaim(
  event: LifeEvent,
  ep: Episode,
  gap: { start: Millis; end: Millis },
  observations: Map<string, Observation>,
  config: EngineConfig,
): Draft {
  const gapMin = (gap.end - gap.start) / MINUTE;
  const activity = event.observationIds
    .map((id) => observations.get(id)!)
    .filter(
      (o) =>
        o.source !== "location" &&
        o.time.clock !== "received" &&
        o.time.at >= gap.start &&
        o.time.at < gap.end,
    );
  const before = ep.fixIds.find(
    (id) => observations.get(id)!.time.at === gap.start,
  );
  const after = ep.fixIds.find(
    (id) => observations.get(id)!.time.at === gap.end,
  );
  const confidence = combine(
    0.9 * Math.exp(-gapMin / 240),
    activity.slice(0, 4).map(() => 0.65),
  );
  return {
    eventId: event.id,
    type: "presence",
    statement: `Probably stayed at ${placeName(config, event.placeId)} during a ${Math.round(gapMin)}-minute gap in location data${
      activity.length ? ` (phone was in use ${activity.length === 1 ? "once" : `${activity.length} times`})` : ""
    }`,
    at: gap.start,
    end: gap.end,
    label: "inference",
    rule: "bridge-gap",
    evidenceIds: [before, after, ...activity.map((o) => o.id)].filter(
      (id): id is string => Boolean(id),
    ),
    counterEvidenceIds: [],
    confidence,
  };
}

function planClaims(
  match: PlanMatch,
  events: LifeEvent[],
  observations: Map<string, Observation>,
  config: EngineConfig,
): Draft[] {
  const { plan } = match;
  const title = String(plan.text ?? "Calendar event");
  const location = plan.meta.location ? ` at ${plan.meta.location}` : "";
  const start = plan.time.at;
  const end = plan.time.end ?? start + 30 * MINUTE;
  // The matched event, else whatever covers the plan's time (a planned event if nothing else does).
  const host = match.event ?? events.find((e) => e.start < end && e.end > start);
  if (!host) return [];

  const drafts: Draft[] = [
    {
      eventId: host.id,
      type: "plan",
      statement: `Calendar: ${title}${location}, ${localClock(start, config.utcOffsetMinutes)}–${localClock(end, config.utcOffsetMinutes)}`,
      at: start,
      end,
      label: "evidence",
      rule: "calendar-entry",
      evidenceIds: [plan.id],
      counterEvidenceIds: [],
      confidence: 0.95,
    },
  ];

  if (match.event) {
    // Supporting text: observations in the event that mention the plan's topic.
    const topic = new Set(keywords(title));
    const supporting = match.event.observationIds
      .map((id) => observations.get(id)!)
      .filter((o) => o.text && keywords(o.text).some((w) => topic.has(w)));
    drafts.push({
      eventId: match.event.id,
      type: "activity",
      statement: `${title} took place here`,
      at: match.event.start,
      end: match.event.end,
      label: "inference",
      rule: "plan-supported",
      evidenceIds: [plan.id, ...supporting.map((o) => o.id)],
      counterEvidenceIds: [],
      confidence: combine(0.6, [0.8, ...supporting.slice(0, 3).map(() => 0.7)]),
    });
  } else {
    const elsewhere = events.filter(
      (e) =>
        e.kind === "stay" &&
        e.start < end &&
        e.end > start &&
        e.placeId !== match.planPlaceId,
    );
    const cancelled = match.cancelledBy ? [match.cancelledBy] : [];
    if (!elsewhere.length && !cancelled.length) {
      // No sign either way: say so instead of guessing it didn't happen.
      drafts.push({
        eventId: host.id,
        type: "plan",
        statement: `Nothing on the phone confirms or rules out ${title}`,
        at: start,
        end,
        label: "inference",
        rule: "plan-unverified",
        evidenceIds: [],
        counterEvidenceIds: [],
        confidence: 0.5,
      });
      return drafts;
    }
    const why = match.cancelledBy ? `; a ${match.cancelledBy.source === "voice" ? "note" : "message"} says it was cancelled or skipped` : "";
    drafts.push({
      eventId: host.id,
      type: "plan",
      statement: `${title} probably didn't happen${elsewhere.length ? ` (you were at ${placeName(config, elsewhere[0]!.placeId)})` : ""}${why}`,
      at: start,
      end,
      label: "inference",
      rule: "plan-unsupported",
      evidenceIds: [
        ...cancelled.map((o) => o.id),
        ...elsewhere.flatMap((e) => e.observationIds.slice(0, 2)),
      ],
      counterEvidenceIds: [plan.id],
      confidence: combine(0.6, [
        ...(elsewhere.length ? [0.9] : []),
        ...cancelled.map(() => 0.9),
      ]),
    });
  }

  return drafts;
}
