import { Spark } from '@/components/brand/spark';
import * as React from 'react';
import { Text, View } from 'react-native';

/** "lifecache" in Inter SemiBold with the spark in the top corner, like a superscript. */
export function Wordmark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <View
      className="flex-row items-start"
      accessibilityRole="header"
      accessibilityLabel="LifeCache">
      {/* A logo: it stays the same size whatever the text size. */}
      <Text
        allowFontScaling={false}
        className={className ?? 'font-inter-semibold text-foreground'}
        style={{ fontSize: size, lineHeight: size * 1.1, letterSpacing: -0.035 * size }}>
        lifecache
      </Text>
      <View style={{ marginLeft: size * 0.06, marginTop: -size * 0.08 }}>
        <Spark size={size * 0.62} />
      </View>
    </View>
  );
}
