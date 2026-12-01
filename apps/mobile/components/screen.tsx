import { useTabBarClearance } from '@/components/nav/tab-bar';
import { cn } from '@/lib/utils';
import * as React from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Scrollable tab screen: safe-area top, 16 px gutters, room for the tab bar. */
export function Screen({ children, className, contentContainerStyle, ...props }: ScrollViewProps & { className?: string }) {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  return (
    <ScrollView
      className={cn('flex-1 bg-background', className)}
      contentContainerStyle={[{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: clearance }, contentContainerStyle]}
      showsVerticalScrollIndicator={false}
      {...props}>
      {children}
    </ScrollView>
  );
}
