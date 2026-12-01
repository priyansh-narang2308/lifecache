import { haptic } from '@/lib/preferences';
import type { Tabs } from 'expo-router';
import {
  CalendarDaysIcon,
  LayersIcon,
  SearchIcon,
  ShieldCheckIcon,
  type LucideIcon,
} from 'lucide-react-native';
import type * as React from 'react';

export type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
type Route = TabBarProps['state']['routes'][number];

/** The four tabs, by route name. */
export const TABS: Record<string, { label: string; icon: LucideIcon }> = {
  index: { label: 'Ask', icon: SearchIcon },
  days: { label: 'Days', icon: CalendarDaysIcon },
  sources: { label: 'Sources', icon: LayersIcon },
  privacy: { label: 'Privacy', icon: ShieldCheckIcon },
};

/** Switch to a tab the way React Navigation expects, with a selection tick. */
export function pressTab({ navigation }: TabBarProps, route: Route, focused: boolean) {
  const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
  if (!focused && !event.defaultPrevented) {
    haptic.selection();
    navigation.navigate(route.name, route.params);
  }
}
