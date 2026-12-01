import { BlurView } from 'expo-blur';
import * as React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

/** Fill opacity on Android, where there is no cheap live blur to keep text over content readable. */
const ANDROID_ALPHA = 0.94;

/** The same colour with a different alpha: "rgba(30,30,34,0.6)" → "rgba(30,30,34,0.94)". */
function opaquer(rgba: string): string {
  return rgba.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, `rgba($1,$2,$3,${ANDROID_ALPHA})`);
}

/**
 * Frosted glass over scrolling content: a live blur on iPhone, a near-solid fill on
 * Android. `fill` is the iPhone tint, as rgba; Android uses it almost opaque.
 */
export function Frosted({
  intensity,
  fill,
  style,
  children,
}: {
  intensity: number;
  fill: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  if (Platform.OS !== 'ios') return <View style={[{ backgroundColor: opaquer(fill) }, style]}>{children}</View>;
  return (
    <BlurView intensity={intensity} tint="dark" style={[{ backgroundColor: fill }, style]}>
      {children}
    </BlurView>
  );
}
