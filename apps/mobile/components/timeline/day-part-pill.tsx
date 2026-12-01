import { TEXT_SCALE } from '@/components/typography';
import { Frosted } from '@/components/frosted';
import * as React from 'react';
import { Text, View } from 'react-native';

/** Frosted sticky pill marking a part of the day (Luma's "Tomorrow · Wednesday" pill). */
export function DayPartPill({ label, range }: { label: string; range: string }) {
  return (
    <View className="flex-row bg-transparent py-2">
      <View style={{ borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' }}>
        <Frosted
          intensity={24}
          fill="rgba(21,21,21,0.64)"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 30, paddingLeft: 10, paddingRight: 12 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE.label} style={{ fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#FFFFFF' }}>{label}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE.label} style={{ fontFamily: 'Inter_500Medium', fontSize: 13, color: 'rgba(255,255,255,0.5)', fontVariant: ['tabular-nums'] }}>
            {range}
          </Text>
        </Frosted>
      </View>
    </View>
  );
}
