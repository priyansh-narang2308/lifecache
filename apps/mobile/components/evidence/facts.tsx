import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import * as React from 'react';
import { View } from 'react-native';

export type Fact = { label: string; value: string };

/** Label / value rows: the record's own details, exactly as stored. */
export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <Surface className="mt-5 px-4">
      {facts.map((f, i) => (
        <View key={f.label} className={`flex-row gap-4 py-3 ${i ? 'border-t border-white/[0.05]' : ''}`}>
          <T variant="meta" className="w-[92px] text-[14px] leading-5">{f.label}</T>
          <T className="flex-1 text-[14px] leading-5 text-foreground">{f.value}</T>
        </View>
      ))}
    </Surface>
  );
}
