import { TEXT_SCALE } from '@/components/typography';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import type { Claim, Narration as NarrationData } from '@lifecache/engine';
import { ShieldCheckIcon } from 'lucide-react-native';
import * as React from 'react';
import { Text, View } from 'react-native';

/**
 * The answer as a short story. Every sentence ends with numbered citations to the
 * claims it rests on; tapping one shows that claim. Nothing is said without one.
 */
export function Narration({
  narration,
  claims,
  onCite,
}: {
  narration: NarrationData;
  claims: Map<string, Claim>;
  onCite: (claim: Claim, number: number) => void;
}) {
  const t = useTokens();
  // Number each claim the first time it is cited, so repeated citations share a number.
  const numbers = new Map<string, number>();
  for (const s of narration.sentences)
    for (const id of s.claimIds) if (!numbers.has(id)) numbers.set(id, numbers.size + 1);

  return (
    <Surface className="gap-3 p-4">
      <Text
        className="font-inter text-[16.5px] leading-[26px] text-foreground"
        maxFontSizeMultiplier={TEXT_SCALE.body}
        accessibilityRole="text">
        {narration.sentences.map((s, i) => (
          <Text key={i}>
            {i ? ' ' : ''}
            {s.text}
            {[...s.claimIds]
              .sort((a, b) => numbers.get(a)! - numbers.get(b)!)
              .map((id) => {
                const claim = claims.get(id);
                const n = numbers.get(id)!;
                if (!claim) return null;
                return (
                  <Text
                    key={id}
                    onPress={() => onCite(claim, n)}
                    accessibilityRole="link"
                    accessibilityLabel={`Source ${n}: ${claim.label === 'evidence' ? 'evidence' : 'inferred'}`}
                    suppressHighlighting={false}
                    style={{
                      color: claim.label === 'evidence' ? t.ink2 : t.accent,
                      fontFamily: 'Inter_600SemiBold',
                      fontSize: 12,
                    }}>
                    {` ${n}`}
                  </Text>
                );
              })}
          </Text>
        ))}
      </Text>
      <View className="flex-row items-start gap-1.5 border-t border-white/[0.06] pt-3">
        <ShieldCheckIcon size={14} color={t.ok} strokeWidth={2.2} style={{ marginTop: 2 }} />
        <T variant="meta" className="flex-1 text-[12.5px] leading-[18px]">
          {narration.source === 'model'
            ? 'Written on this phone by Apple Intelligence'
            : 'Written from the evidence by rules'}
          . Every sentence was checked against the claims it cites: times, places and people must
          match, and guesses must say so. Tap a number to see its source;{' '}
          <Text style={{ color: t.accent }}>violet</Text> numbers are inferences.
        </T>
      </View>
    </Surface>
  );
}
