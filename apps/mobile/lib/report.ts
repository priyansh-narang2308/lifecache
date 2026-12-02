import {
  band,
  localClock,
  type Answer,
  type Claim,
  type Contradiction,
  type EngineConfig,
  type ExperienceGraph,
  type LifeEvent,
  type Narration,
  type Source,
} from '@lifecache/engine';
import { claimText } from './claim-text';
import { longDate } from './timeline';

export type ReportMoment =
  | {
      kind: 'claim';
      at: number;
      claim: Claim;
      source?: Source;
      tone: 'evidence' | 'inferred';
    }
  | {
      kind: 'conflict';
      at: number;
      conflict: Contradiction;
      title: string;
      detail: string;
    };

export type ReportBrief = {
  groups: { event: LifeEvent; placeName?: string; moments: ReportMoment[] }[];
};

const BAND_LABEL = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
} as const;

const FOOTER = 'Generated on-device by LifeCache · 0 bytes uploaded';

function citationNumbers(narration: Narration | null): Map<string, number> {
  const numbers = new Map<string, number>();
  if (!narration) return numbers;
  for (const s of narration.sentences) {
    for (const id of s.claimIds) {
      if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
    }
  }
  return numbers;
}

/**
 * Formats an Answer screen reconstruction as a self-contained plain-text report
 * preserving Evidence vs. Inferred labels, conflict notices, and claim citations.
 */
export function formatAnswerReport({
  question,
  answer,
  brief,
  narration,
  graph,
  config,
  synthetic,
}: {
  question: string;
  answer: Answer;
  brief: ReportBrief | null;
  narration: Narration | null;
  graph: ExperienceGraph;
  config: EngineConfig;
  synthetic?: boolean;
}): string {
  const tz = config.utcOffsetMinutes;
  const lines: string[] = [
    `LifeCache: ${question.trim()}`,
    `Scope: ${answer.question.window?.label ?? 'Any time'}${synthetic ? ' · Synthetic demo day' : ''}`,
  ];

  if (narration?.sentences.length) {
    const numbers = citationNumbers(narration);
    const claimById = new Map(graph.claims.map((c) => [c.id, c]));
    lines.push('', 'Account');
    const story = narration.sentences
      .map((s) => {
        const cites = [...s.claimIds]
          .sort((a, b) => (numbers.get(a) ?? 0) - (numbers.get(b) ?? 0))
          .map((id) => `[${numbers.get(id)}]`)
          .join('');
        return `${s.text}${cites ? ` ${cites}` : ''}`;
      })
      .join(' ');
    lines.push(story);

    const ordered = [...numbers.entries()].sort((a, b) => a[1] - b[1]);
    if (ordered.length) {
      lines.push('', 'Citations');
      for (const [id, n] of ordered) {
        const claim = claimById.get(id);
        if (!claim) continue;
        const tag = claim.label === 'evidence' ? 'Evidence' : 'Inferred';
        lines.push(`[${n}] [${tag}] ${localClock(claim.at, tz)} · ${claim.statement}`);
      }
    }
  }

  if (brief?.groups.length) {
    lines.push('', 'Timeline');
    let momentNumber = 0;
    for (const group of brief.groups) {
      const { event, placeName } = group;
      const span = `${localClock(event.start, tz)}–${localClock(event.end, tz)}`;
      const where = placeName && event.kind !== 'commute' && !event.title.includes(placeName) ? ` · ${placeName}` : '';
      lines.push(`${event.title} (${span}${where})`);
      for (const m of group.moments) {
        momentNumber += 1;
        if (m.kind === 'conflict') {
          lines.push(`  ${momentNumber}. [Conflict] ${m.title}: ${m.detail}`);
        } else {
          const tag = m.tone === 'evidence' ? 'Evidence' : 'Inferred';
          const rule = m.tone === 'inferred' ? ` (${m.claim.rule})` : '';
          lines.push(`  ${momentNumber}. [${tag}] ${localClock(m.at, tz)} · ${claimText(m.claim, m.source)}${rule}`);
        }
      }
    }
  }

  lines.push('', FOOTER);
  return lines.join('\n');
}

/**
 * Formats a single reconstructed event (Evidence, Inferred rules, and Conflicts)
 * for offline sharing or incident documentation.
 */
export function formatEventReport({
  event,
  graph,
  config,
  synthetic,
}: {
  event: LifeEvent;
  graph: ExperienceGraph;
  config: EngineConfig;
  synthetic?: boolean;
}): string {
  const tz = config.utcOffsetMinutes;
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const place = config.places.find((p) => p.id === event.placeId)?.name;
  const time =
    event.start === event.end
      ? localClock(event.start, tz)
      : `${localClock(event.start, tz)}–${localClock(event.end, tz)}`;

  const lines: string[] = [
    event.title,
    `${longDate(event.start, tz)} · ${time}${synthetic ? ' · Synthetic demo day' : ''}`,
  ];
  if (place && event.kind !== 'commute' && !event.title.includes(place)) lines.push(`Place: ${place}`);
  if (event.people.length) lines.push(`People: ${event.people.join(', ')}`);
  lines.push(`Confidence: ${BAND_LABEL[band(event.confidence)]} (${Math.round(event.confidence * 100)}%)`);

  const conflicts = graph.contradictions.filter((x) => x.eventId === event.id);
  if (conflicts.length) {
    lines.push('', 'Conflicts');
    for (const c of conflicts) lines.push(`- [Conflict] ${c.summary}`);
  }

  const evidence: Claim[] = graph.claims
    .filter((c) => c.eventId === event.id && c.label === 'evidence' && c.type !== 'presence')
    .sort((a, b) => a.at - b.at);
  if (evidence.length) {
    lines.push('', 'Evidence');
    for (const c of evidence) {
      const source = byId.get(c.evidenceIds[0] ?? '')?.source;
      lines.push(`- [Evidence] ${localClock(c.at, tz)} · ${claimText(c, source)}`);
    }
  }

  const inferred = graph.claims
    .filter((c) => c.eventId === event.id && c.label === 'inference')
    .sort((a, b) => a.at - b.at);
  if (inferred.length) {
    lines.push('', 'Inferred');
    for (const c of inferred) {
      lines.push(`- [Inferred] ${localClock(c.at, tz)} · ${c.statement} (${c.rule})`);
    }
  }

  lines.push('', FOOTER);
  return lines.join('\n');
}
