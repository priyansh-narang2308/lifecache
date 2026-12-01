import { Chip } from '@/components/chip';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { CONFLICT_LABEL } from '@/lib/conflicts';
import { useCorrections } from '@/lib/store';
import { useTokens } from '@/lib/use-tokens';
import { conflictKey, type Contradiction } from '@lifecache/engine';
import { useRouter } from 'expo-router';
import { CheckIcon, ChevronRightIcon, PencilIcon, ShuffleIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

/** One conflict on the event screen: what disagrees and why; opens the full conflict sheet. */
export function ConflictCard({ conflict }: { conflict: Contradiction }) {
  const t = useTokens();
  const router = useRouter();
  const answer = useCorrections().answers[conflictKey(conflict)];

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/conflict/[id]', params: { id: conflict.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${CONFLICT_LABEL[conflict.type]}: ${conflict.summary}`}
      accessibilityHint="Opens both sides of the conflict"
      className="active:opacity-80">
      <Surface kind="conflict" className="gap-2 p-4">
        <View className="flex-row items-center gap-2">
          <Chip kind="conflict" label={CONFLICT_LABEL[conflict.type]} icon={ShuffleIcon} />
          {answer ? (
            answer.verdict === 'confirmed' ? (
              <Chip kind="ok" label="You confirmed" icon={CheckIcon} />
            ) : (
              <Chip kind="inferred" label="You corrected" icon={PencilIcon} />
            )
          ) : null}
          <View className="flex-1" />
          <ChevronRightIcon size={16} color={t.ink3} />
        </View>
        <T className="text-[15px] leading-[22px] text-foreground">{conflict.summary}</T>
        <T variant="meta" className="text-[13px] leading-[18px]">
          Why: {conflict.reason}
        </T>
      </Surface>
    </Pressable>
  );
}
