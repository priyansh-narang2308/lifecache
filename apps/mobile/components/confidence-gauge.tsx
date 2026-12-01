import { T } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import { band } from '@lifecache/engine';
import * as React from 'react';
import { View } from 'react-native';

/** The engine's bands (packages/engine/src/confidence.ts): low < 60%, medium < 85%, high above. */
const BANDS = [
  { key: 'low', label: 'Low', from: 0, to: 0.6 },
  { key: 'medium', label: 'Medium', from: 0.6, to: 0.85 },
  { key: 'high', label: 'High', from: 0.85, to: 1 },
] as const;

const BAND_LABEL = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
} as const;

/**
 * The exact confidence as a percentage, on a bar split into the three bands the
 * rest of the app shows as a 3-bar meter. Only the "Why?" sheet shows the number.
 */
export function ConfidenceGauge({ confidence }: { confidence: number }) {
  const t = useTokens();
  const pct = Math.round(confidence * 100);
  const current = band(confidence);

  return (
    <View
      accessible
      accessibilityLabel={`${pct} percent, ${BAND_LABEL[current].toLowerCase()}`}
      className="gap-3">
      <View className="flex-row items-baseline gap-2">
        <T className="font-inter-bold text-[34px] leading-[40px] text-foreground">{pct}%</T>
        <T variant="meta" className="text-[15px]">
          {BAND_LABEL[current]}
        </T>
      </View>
      <View className="flex-row gap-1">
        {BANDS.map((b) => {
          // How much of this band's segment the confidence fills.
          const fill = Math.min(1, Math.max(0, (confidence - b.from) / (b.to - b.from)));
          const active = b.key === current;
          return (
            <View key={b.key} style={{ flex: b.to - b.from }} className="gap-1.5">
              <View
                className="h-2 overflow-hidden rounded-full"
                style={{ backgroundColor: t.rail }}>
                <View
                  style={{
                    width: `${fill * 100}%`,
                    height: '100%',
                    borderRadius: 4,
                    backgroundColor: t.ink,
                    opacity: active ? 0.9 : 0.35,
                  }}
                />
              </View>
              <T
                className={
                  active
                    ? 'font-inter-semibold text-[12px] text-foreground'
                    : 'font-inter-medium text-[12px] text-foreground/[0.55]'
                }>
                {b.label}
              </T>
            </View>
          );
        })}
      </View>
    </View>
  );
}
