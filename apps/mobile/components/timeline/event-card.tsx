import { Chip } from '@/components/chip';
import { ConfidenceMeter } from '@/components/confidence-meter';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { claimText } from '@/lib/claim-text';
import { shortDate, type TimelineEvent } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { localClock, type Contradiction } from '@lifecache/engine';
import {
  MapPinIcon,
  ShuffleIcon,
  SparklesIcon,
  TriangleAlertIcon,
  UsersIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

/** One-line version of a data-quality note; the full explanation lives on the event detail screen. */
function noteText(note: Contradiction): string {
  if (note.type === 'physical') {
    const n = note.disputedIds.length;
    const accuracy = /±(\d+) m/.exec(note.summary)?.[1];
    return `${n} GPS reading${n === 1 ? '' : 's'} ignored${accuracy ? ` · bounced ±${accuracy} m` : ''}`;
  }
  if (note.type === 'provenance') {
    const n = note.disputedIds.length;
    return n === 1 ? 'Forwarded photo · its real time is unknown' : `${n} forwarded photos · their real times are unknown`;
  }
  return note.summary;
}

/**
 * One reconstructed event on the timeline. The card's shape says how we know:
 * solid = backed by evidence, dashed violet = inferred (travel), amber = a conflict.
 */
export function EventCard({
  item,
  tz,
  dayFrom = -Infinity,
}: {
  item: TimelineEvent;
  tz: number;
  /** When the shown day starts: times on another day say which. */
  dayFrom?: number;
}) {
  const t = useTokens();
  const { event, tone } = item;
  const DAY = 86_400_000;
  // "Yesterday 15:27", "Sat 15:27", "tomorrow 08:30": which day, when it isn't this one.
  const before = event.start < dayFrom - DAY ? `${shortDate(event.start, tz).split(',')[0]} ` : 'Yesterday ';
  const after = event.end >= dayFrom + 2 * DAY ? `${shortDate(event.end, tz).split(',')[0]} ` : 'tomorrow ';
  const start = `${event.start < dayFrom ? before : ''}${localClock(event.start, tz)}`;
  const end = `${event.end >= dayFrom + DAY ? after : ''}${localClock(event.end, tz)}`;
  const time = event.start === event.end ? start : `${start} – ${end}`;

  return (
    <Surface kind={tone} className="gap-3 p-4">
      <View className="flex-row items-center gap-2">
        <T variant="meta">{time}</T>
        {tone === 'conflict' ? <Chip kind="conflict" label="Conflict" icon={ShuffleIcon} /> : null}
        {tone === 'inferred' ? <Chip kind="inferred" label="Inferred" icon={SparklesIcon} /> : null}
        <View className="flex-1" />
        <ConfidenceMeter confidence={event.confidence} />
      </View>

      <View className="gap-1">
        <T variant="cardTitle" className={tone === 'inferred' ? 'text-foreground/80' : undefined}>
          {event.title}
        </T>
        {item.placeName && event.kind !== 'commute' && !event.title.includes(item.placeName) ? (
          <View className="flex-row items-center gap-1.5">
            <MapPinIcon size={13} color={t.ink3} strokeWidth={2.2} />
            <T variant="meta" numberOfLines={1}>
              {item.placeName}
            </T>
          </View>
        ) : null}
        {event.people.length ? (
          <View className="flex-row items-center gap-1.5">
            <UsersIcon size={13} color={t.ink3} strokeWidth={2.2} />
            <T variant="meta" numberOfLines={1}>
              with {event.people.join(', ')}
            </T>
          </View>
        ) : null}
      </View>

      {item.conflicts.map((c) => (
        <View key={c.id} className="rounded-thumb bg-conflict/[0.08] p-3">
          <T className="text-[14px] leading-5 text-foreground/85">{c.summary}</T>
        </View>
      ))}

      {item.moments.length ? (
        <View className="gap-2.5">
          {item.moments.map(({ claim, source }) => (
            <View key={claim.id} className="flex-row items-center gap-2.5">
              <T variant="meta" style={{ width: 42 }}>
                {localClock(claim.at, tz)}
              </T>
              <SourceTile source={source} size={26} />
              <T className="flex-1 text-[14px] leading-5" numberOfLines={2}>
                {claimText(claim, source)}
              </T>
            </View>
          ))}
        </View>
      ) : null}

      {item.inferences.map((c) => (
        <View
          key={c.id}
          className="rounded-thumb flex-row items-start gap-2.5 border border-dashed border-accent/40 bg-accent/[0.04] p-3">
          <SparklesIcon size={15} color={t.accent} strokeWidth={2.2} style={{ marginTop: 2 }} />
          <T className="flex-1 text-[14px] leading-5">{c.statement}</T>
        </View>
      ))}

      {item.notes.map((n) => (
        <View key={n.id} className="flex-row items-start gap-2.5">
          <TriangleAlertIcon
            size={14}
            color={t.conflict}
            strokeWidth={2.2}
            style={{ marginTop: 3 }}
          />
          <T variant="meta" className="flex-1 leading-5">
            {noteText(n)}
          </T>
        </View>
      ))}

      {item.moreEvidence > 0 ? (
        <T variant="meta">
          +{item.moreEvidence} more {item.moreEvidence === 1 ? 'piece' : 'pieces'} of evidence
        </T>
      ) : null}
    </Surface>
  );
}
