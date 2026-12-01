import { Screen } from '@/components/screen';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import * as React from 'react';
import { View } from 'react-native';

/** Temporary tab content until each screen is built in its own step. */
export function Placeholder({ eyebrow, title, description, header }: { eyebrow?: string; title: string; description: string; header?: React.ReactNode }) {
  return (
    <Screen>
      {header}
      {eyebrow ? <T variant="meta" className="mt-2">{eyebrow}</T> : null}
      <T variant="title" className="mt-1">{title}</T>
      <Surface className="mt-5 p-4">
        <View className="gap-1">
          <T variant="cardTitle">Coming in a later step</T>
          <T className="text-[15px] leading-[22px]">{description}</T>
        </View>
      </Surface>
    </Screen>
  );
}
