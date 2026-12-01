import { SOURCES, tint } from '@/lib/sources';
import type { Source } from '@lifecache/engine';
import * as React from 'react';
import { View } from 'react-native';

/** 32 px rounded tile with the source's icon on a 14% tint of its colour. */
export function SourceTile({ source, size = 32 }: { source: Source; size?: number }) {
  const { colour, icon: Icon, label } = SOURCES[source];
  return (
    <View
      accessibilityLabel={label}
      style={{ width: size, height: size, borderRadius: size * 0.31, backgroundColor: tint(colour, 0.14), alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={size * 0.53} color={colour} strokeWidth={2} />
    </View>
  );
}
