import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DOCKED_CLEARANCE, DockedTabBar } from './docked-tab-bar';
import { FLOATING_CLEARANCE, FloatingTabBar } from './floating-tab-bar';
import type { TabBarProps } from './tabs';

/**
 * Each platform gets the bar that feels native there: a floating frosted pill on
 * iPhone, a bar docked to the bottom edge on Android.
 */
const DOCKED = Platform.OS === 'android';

export function TabBar(props: TabBarProps) {
  return DOCKED ? <DockedTabBar {...props} /> : <FloatingTabBar {...props} />;
}

/** Bottom padding for a tab screen's scrolling content, so its end clears the bar. */
export function useTabBarClearance(): number {
  const insets = useSafeAreaInsets();
  return DOCKED ? DOCKED_CLEARANCE : FLOATING_CLEARANCE + insets.bottom;
}
