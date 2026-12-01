import { buildConflictView } from '@/lib/conflicts';
import type {
  Claim,
  Contradiction,
  EngineConfig,
  ExperienceGraph,
  LifeEvent,
  Observation,
  Source,
} from '@lifecache/engine';

/** Records shown as moments on their own. */
const EVIDENCE_RULES = new Set([
  'exif-capture',
  'screenshot-file',
  'recording-start',
  'file-modified',
  'received-media',
  'calendar-entry',
  'user-correction',
]);
/** Inferences worth a moment; place and plan presence are already the event itself. */
const INFERENCE_RULES = new Set([
  'move-segmentation',
  'plan-unverified',
  'bridge-gap',
  'unseen-trip',
  'forwarded-capture-window',
  'caption-place',
  'plan-split',
]);
const MAJOR = new Set(['spatial', 'temporal', 'existence']);
/** App sessions shorter than this, or in apps that just duplicate another moment, are left out. */
const MIN_SESSION_MS = 5 * 60_000;
const NOISY_APPS = new Set(['WhatsApp', 'Camera', 'Recorder']);

export type Moment =
  | {
      kind: 'claim';
      key: string;
      at: number;
      claim: Claim;
      source?: Source;
      tone: 'evidence' | 'inferred';
    }
  | {
      kind: 'conflict';
      key: string;
      at: number;
      conflict: Contradiction;
      title: string;
      detail: string;
    };

export type MomentGroup = { event: LifeEvent; placeName?: string; moments: Moment[] };

export type Brief = {
  groups: MomentGroup[];
  /** Which moment (by key) stands for each claim, so a citation can jump to it. */
  momentOfClaim: Map<string, string>;
};

/**
 * The answer as a brief: the moments of each event in order, each labelled as
 * evidence, inferred or a conflict. Conflicts replace the calendar entries they
 * dispute, so "Calendar says Room 204 · Phone says Seminar Hall B" is one moment.
 */
export function buildBrief(
  graph: ExperienceGraph,
  config: EngineConfig,
  eventIds: string[]
): Brief {
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const momentOfClaim = new Map<string, string>();
  const groups: MomentGroup[] = [];

  for (const id of eventIds) {
    const event = graph.events.find((e) => e.id === id);
    if (!event) continue;
    const claims = graph.claims.filter((c) => c.eventId === id);
    const conflicts = graph.contradictions.filter((c) => c.eventId === id && MAJOR.has(c.type));
    const disputedPlans = new Set(conflicts.flatMap((c) => c.disputedIds));
    const moments: Moment[] = [];

    for (const conflict of conflicts) {
      const view = buildConflictView(conflict, graph, config);
      const plan = byId.get(conflict.disputedIds[0] ?? '');
      const key = `cx:${conflict.id}`;
      moments.push({
        kind: 'conflict',
        key,
        at: plan?.time.at ?? event.start,
        conflict,
        title: view.question,
        detail: `${view.disputed.label}: ${view.disputed.value} · ${view.favoured.label}: ${view.favoured.value}`,
      });
      // Citations of the disputed plan, or of the inference that it didn't happen, land on this card.
      for (const c of claims) {
        const disputes =
          c.evidenceIds.some((x) => conflict.disputedIds.includes(x)) ||
          c.counterEvidenceIds.some((x) => conflict.disputedIds.includes(x));
        if (disputes && (c.rule === 'calendar-entry' || c.rule === 'plan-unsupported'))
          momentOfClaim.set(c.id, key);
      }
    }

    for (const claim of claims) {
      const source = byId.get(claim.evidenceIds[0] ?? '')?.source;
      if (!shown(claim, byId, disputedPlans, graph)) continue;
      const key = `cl:${claim.id}`;
      moments.push({
        kind: 'claim',
        key,
        at: claim.at,
        claim,
        source,
        tone: claim.label === 'evidence' ? 'evidence' : 'inferred',
      });
      momentOfClaim.set(claim.id, key);
    }

    moments.sort((a, b) => a.at - b.at);
    groups.push({
      event,
      placeName: config.places.find((p) => p.id === event.placeId)?.name,
      moments,
    });
  }
  return { groups, momentOfClaim };
}

function shown(
  claim: Claim,
  byId: Map<string, Observation>,
  disputedPlans: Set<string>,
  graph: ExperienceGraph
): boolean {
  if (claim.type === 'arrival' || claim.type === 'departure') return true;
  if (INFERENCE_RULES.has(claim.rule)) return true;
  if (claim.rule === 'calendar-entry')
    return !claim.evidenceIds.some((id) => disputedPlans.has(id));
  if (EVIDENCE_RULES.has(claim.rule)) return true;
  const o = byId.get(claim.evidenceIds[0] ?? '');
  if (claim.rule === 'usage-event' && o) {
    return (
      !NOISY_APPS.has(String(o.meta.app)) && (o.time.end ?? o.time.at) - o.time.at >= MIN_SESSION_MS
    );
  }
  if (claim.rule === 'message-timestamp' && o) {
    // Shared files, and messages that settled a conflict ("Prof is running late").
    return (
      Boolean(o.meta.attachment) ||
      graph.contradictions.some((c) => c.favouredIds.includes(o.id) && MAJOR.has(c.type))
    );
  }
  return false;
}
