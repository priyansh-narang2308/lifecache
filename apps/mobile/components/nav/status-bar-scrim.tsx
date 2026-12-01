import * as React from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/** Fades scrolled content out under the status bar so it never collides with the clock. */
export function StatusBarScrim({
  height,
  colour,
  scrollY,
}: {
  height: number;
  colour: string;
  scrollY: SharedValue<number>;
}) {
  const { width } = useWindowDimensions();
  // Invisible at rest (so the header tint shows), fully in once content scrolls under the clock.
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 60], [0, 1], 'clamp'),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', top: 0, left: 0, right: 0, height }, style]}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colour} stopOpacity={1} />
            <Stop offset="0.7" stopColor={colour} stopOpacity={0.85} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#scrim)" />
      </Svg>
    </Animated.View>
  );
}
