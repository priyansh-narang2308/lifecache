import { BRAND } from '@/lib/theme';
import * as React from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';

export const PETAL_PATH = 'M0 0 C 14 -9, 15 -27, 0 -41 C -15 -27, -14 -9, 0 0 Z';
export const PETAL_COLOURS = [BRAND.photo, BRAND.voice, BRAND.place, BRAND.plan] as const;

type SparkProps = {
  size: number;
  mono?: string;
  dot?: boolean;
};

export function Spark({ size, mono, dot = !mono }: SparkProps) {
  return (
    <Svg width={size} height={size} viewBox="-44 -44 88 88" accessibilityLabel="LifeCache">
      <G>
        {PETAL_COLOURS.map((colour, i) => (
          <Path key={i} d={PETAL_PATH} fill={mono ?? colour} transform={`rotate(${i * 90})`} />
        ))}
      </G>
      {dot ? <Circle r={4.2} fill="#FFFFFF" /> : null}
    </Svg>
  );
}
