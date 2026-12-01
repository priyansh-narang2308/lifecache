import { T, TEXT_SCALE } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import { haptic } from '@/lib/preferences';
import * as React from 'react';
import { FlatList, Pressable, View } from 'react-native';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-26" → weekday and date, read as a calendar date (no time zone involved). */
function parts(day: string) {
  const d = new Date(`${day}T12:00:00Z`);
  return {
    weekday: WEEKDAYS[d.getUTCDay()]!,
    date: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`,
  };
}

/**
 * Horizontal row of the days that have events, newest on the right and in view. Inverted,
 * so it opens on the newest day without scrolling, and virtualised for long histories.
 */
export function DayStrip({
  days,
  selected,
  onSelect,
}: {
  days: string[];
  selected: string;
  onSelect: (day: string) => void;
}) {
  const t = useTokens();
  const newestFirst = React.useMemo(() => [...days].reverse(), [days]);
  return (
    <FlatList
      horizontal
      inverted
      data={newestFirst}
      keyExtractor={(day) => day}
      extraData={selected}
      initialNumToRender={8}
      showsHorizontalScrollIndicator={false}
      ItemSeparatorComponent={() => <View style={{ width: 8 }} />}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      renderItem={({ item: day }) => {
        const on = day === selected;
        const { weekday, date } = parts(day);
        return (
          <Pressable
            onPress={() => {
              haptic.selection();
              onSelect(day);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${weekday} ${date}`}
            className={
              on
                ? 'items-center rounded-2xl bg-foreground px-3.5 py-2'
                : 'items-center rounded-2xl px-3.5 py-2 active:opacity-70 bg-white/[0.07]'
            }>
            <T
              maxFontSizeMultiplier={TEXT_SCALE.label}
              className="font-inter-semibold text-[12px]"
              style={{ color: on ? t.background : t.ink3 }}>
              {weekday}
            </T>
            <T
              maxFontSizeMultiplier={TEXT_SCALE.label}
              className="font-inter-semibold text-[14px]"
              style={{ color: on ? t.background : t.ink }}>
              {date}
            </T>
          </Pressable>
        );
      }}
    />
  );
}
