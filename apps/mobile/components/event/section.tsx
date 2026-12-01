import { Surface, type SurfaceKind } from '@/components/surface';
import { T } from '@/components/typography';
import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

/** A titled group on the event screen; rows inside are separated by hairlines. */
export function Section({
  title,
  hint,
  kind = 'plain',
  onLayout,
  children,
}: {
  title: string;
  hint?: string;
  kind?: SurfaceKind;
  onLayout?: (e: LayoutChangeEvent) => void;
  children: React.ReactNode;
}) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View className="mt-7" onLayout={onLayout}>
      <T variant="caption" className="ml-1 uppercase">{title}</T>
      {hint ? <T variant="meta" className="ml-1 mt-1 text-[13px] leading-[18px]">{hint}</T> : null}
      <Surface kind={kind} className="mt-2 px-4">
        {rows.map((row, i) => (
          <View key={i} className={i ? 'border-t border-white/[0.05]' : undefined}>
            {row}
          </View>
        ))}
      </Surface>
    </View>
  );
}
