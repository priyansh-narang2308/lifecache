import { SourceTile } from '@/components/source-tile';
import { T } from '@/components/typography';
import { recordText } from '@/lib/evidence';
import { countOf } from '@/lib/sources';
import { useTokens } from '@/lib/use-tokens';
import { localClock, type Observation } from '@lifecache/engine';
import { useRouter } from 'expo-router';
import { ChevronRightIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** Rows for one side's records; location readings collapse into a single summary row. */
export function EvidenceRows({ items, tz }: { items: Observation[]; tz: number }) {
  const t = useTokens();
  const router = useRouter();
  // A record can back a claim twice (a geotagged photo is also a position fix); show it once.
  const unique = [...new Map(items.map((o) => [o.id, o])).values()];
  const readings = unique.filter((o) => o.source === 'location');
  const others = unique.filter((o) => o.source !== 'location').sort((a, b) => a.time.at - b.time.at);
  const accuracies = readings.map((o) => o.geo?.accuracyM ?? 0);
  const times = readings.map((o) => o.time.at);

  return (
    <>
      {readings.length ? (
        <View className="flex-row items-center gap-3 py-2.5" accessible>
          <SourceTile source="location" size={30} />
          <View className="flex-1 gap-0.5">
            <T className="text-[15px] leading-[21px] text-foreground">
              {countOf('location', readings.length)}
            </T>
            <T variant="meta" className="text-[13px]">
              ±{Math.min(...accuracies)}
              {Math.max(...accuracies) !== Math.min(...accuracies)
                ? `–${Math.max(...accuracies)}`
                : ''}{' '}
              m · {localClock(Math.min(...times), tz)}
              {readings.length > 1 ? `–${localClock(Math.max(...times), tz)}` : ''}
            </T>
          </View>
        </View>
      ) : null}
      {others.map((o) => (
        <Pressable
          key={o.id}
          onPress={() => router.push({ pathname: '/evidence/[id]', params: { id: o.id } })}
          accessibilityRole="button"
          accessibilityLabel={recordText(o)}
          accessibilityHint="Opens the original record"
          className="flex-row items-center gap-3 py-2.5 active:opacity-60">
          <SourceTile source={o.source} size={30} />
          <View className="flex-1 gap-0.5">
            <T className="text-[15px] leading-[21px] text-foreground" numberOfLines={2}>
              {recordText(o)}
            </T>
            <T variant="meta" className="text-[13px]">
              {localClock(o.time.at, tz)}
            </T>
          </View>
          <ChevronRightIcon size={16} color={t.ink3} />
        </Pressable>
      ))}
    </>
  );
}
