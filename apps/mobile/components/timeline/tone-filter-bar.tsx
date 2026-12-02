import { T, TEXT_SCALE } from '@/components/typography';
import { haptic } from '@/lib/preferences';
import type { ToneFilter } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { ShuffleIcon, SparklesIcon, type LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

type Item = {
  id: ToneFilter;
  label: string;
  icon?: LucideIcon;
};

const ITEMS: Item[] = [
  { id: 'all', label: 'All' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'inferred', label: 'Inferred', icon: SparklesIcon },
  { id: 'conflict', label: 'Conflicts', icon: ShuffleIcon },
];

/**
 * Interactive filter pills replacing the static legend on DaysScreen: lets the user
 * isolate direct evidence, algorithmic inferences, or conflicts in one tap.
 */
export function ToneFilterBar({
  selected,
  counts,
  onSelect,
}: {
  selected: ToneFilter;
  counts: Record<ToneFilter, number>;
  onSelect: (filter: ToneFilter) => void;
}) {
  const t = useTokens();

  return (
    <View className="flex-row flex-wrap gap-2" accessibilityRole="tablist">
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const active = selected === id;
        const count = counts[id];
        const accentColour =
          id === 'inferred' ? t.accent : id === 'conflict' ? t.conflict : t.ink;
        const bgClass = active
          ? id === 'inferred'
            ? 'border-accent/50 bg-accent/20'
            : id === 'conflict'
              ? 'border-conflict/50 bg-conflict/20'
              : 'border-white/25 bg-white/[0.16]'
          : id === 'inferred'
            ? 'border-accent/25 bg-accent/[0.08]'
            : id === 'conflict'
              ? 'border-conflict/25 bg-conflict/[0.08]'
              : 'border-white/[0.08] bg-white/[0.06]';

        return (
          <Pressable
            key={id}
            onPress={() => {
              haptic.selection();
              onSelect(active && id !== 'all' ? 'all' : id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${label}, ${count} ${count === 1 ? 'event' : 'events'}`}
            className={`min-h-[30px] flex-row items-center gap-1.5 rounded-full border px-3 py-1 active:opacity-75 ${bgClass}`}>
            {Icon ? (
              <Icon
                size={12}
                color={active || id !== 'all' ? accentColour : t.ink3}
                strokeWidth={2.4}
              />
            ) : null}
            <T
              maxFontSizeMultiplier={TEXT_SCALE.label}
              className="font-inter-semibold text-[12px] tracking-wide"
              style={{
                color: active
                  ? accentColour
                  : id === 'inferred'
                    ? t.accent
                    : id === 'conflict'
                      ? t.conflict
                      : t.ink2,
              }}>
              {label}
            </T>
            <T
              maxFontSizeMultiplier={TEXT_SCALE.label}
              className="font-inter-medium text-[11.5px]"
              style={{ color: active ? accentColour : t.ink3 }}>
              {count}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
