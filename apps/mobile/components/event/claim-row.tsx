import { SourceTile } from '@/components/source-tile';
import { T } from '@/components/typography';
import { claimText } from '@/lib/claim-text';
import { ruleLabel } from '@/lib/rules';
import { useTokens } from '@/lib/use-tokens';
import { band, localClock, type Claim, type Source } from '@lifecache/engine';
import { ChevronRightIcon, SparklesIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';

const BAND = { high: 'High', medium: 'Medium', low: 'Low' } as const;

/**
 * One claim: when, what, and how it was worked out. Evidence shows its source and
 * opens the record itself; inference shows a spark and opens "Why?".
 */
export function ClaimRow({ claim, source, tz }: { claim: Claim; source?: Source; tz: number }) {
  const t = useTokens();
  const router = useRouter();
  const time =
    claim.end && claim.end - claim.at > 60_000
      ? `${localClock(claim.at, tz)}–${localClock(claim.end, tz)}`
      : localClock(claim.at, tz);
  const opensRecord =
    claim.label === 'evidence' && source !== undefined && claim.evidenceIds.length > 0;
  const confidence = BAND[band(claim.confidence)];

  return (
    <Pressable
      onPress={() =>
        opensRecord
          ? router.push({ pathname: '/evidence/[id]', params: { id: claim.evidenceIds[0]! } })
          : router.push({ pathname: '/why/[id]', params: { id: claim.id } })
      }
      accessibilityRole="button"
      accessibilityLabel={`${claim.label === 'evidence' ? 'Evidence' : 'Inferred'}: ${claimText(claim, source)}, ${confidence.toLowerCase()} confidence`}
      accessibilityHint={
        opensRecord ? 'Opens the original record' : 'Shows why LifeCache believes this'
      }
      className="active:opacity-60">
      <View className="flex-row gap-3 py-3">
        {opensRecord ? (
          <SourceTile source={source} size={30} />
        ) : (
          <View className="h-[30px] w-[30px] items-center justify-center rounded-tile border border-dashed border-accent/50 bg-accent/10">
            <SparklesIcon size={15} color={t.accent} strokeWidth={2.2} />
          </View>
        )}
        <View className="flex-1 gap-1">
          <T className="text-[15px] leading-[21px] text-foreground">{claimText(claim, source)}</T>
          <T variant="meta" className="text-[13px] leading-[18px]">
            {time} · {ruleLabel(claim.rule)} · {confidence}
          </T>
        </View>
        <ChevronRightIcon size={16} color={t.ink3} style={{ alignSelf: 'center' }} />
      </View>
    </Pressable>
  );
}
