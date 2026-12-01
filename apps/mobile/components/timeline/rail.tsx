import type { Tone } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import * as React from 'react';
import { View } from 'react-native';
import { FadeInDown } from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';

/** Cards rise in one after another, in time order: the day "reconstructing". */
export const reveal = (index: number) =>
  FadeInDown.delay(120 + index * 70)
    .springify()
    .damping(18)
    .stiffness(170);

/** Luma-style dashed rail running down the left of the timeline (`top` > 0 starts it a little lower). */
export function Rail({ colour, top = 6 }: { colour: string; top?: number }) {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 6, top, bottom: 0, width: 2 }}>
      <Svg width={2} height="100%">
        <Line
          x1={1}
          y1={0}
          x2={1}
          y2="100%"
          stroke={colour}
          strokeWidth={2}
          strokeDasharray="3 5"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

export function Dot({ tone }: { tone: Tone }) {
  const t = useTokens();
  const colour = tone === 'conflict' ? t.conflict : tone === 'inferred' ? t.accent : t.ink3;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -21,
        top: 20,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: colour,
        borderWidth: 2,
        borderColor: t.background,
      }}
    />
  );
}
