import { band } from '@lifecache/engine';
import * as React from 'react';
import { View } from 'react-native';
import { useTokens } from '@/lib/use-tokens';

const FILLED = { high: 3, medium: 2, low: 1 } as const;
const LABEL = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' } as const;

/** Three rising bars (High / Medium / Low); never a fake-precise percentage. */
export function ConfidenceMeter({ confidence }: { confidence: number }) {
  const t = useTokens();
  const b = band(confidence);
  return (
    <View accessibilityLabel={LABEL[b]} className="flex-row items-end gap-[2px]" style={{ height: 11 }}>
      {[4, 7, 10].map((h, i) => (
        <View key={h} style={{ width: 3, height: h, borderRadius: 1, backgroundColor: i < FILLED[b] ? t.ink2 : t.rail }} />
      ))}
    </View>
  );
}
