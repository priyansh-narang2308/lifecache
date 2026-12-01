import { TEXT_SCALE } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pressTab, TABS, type TabBarProps } from './tabs';

const BAR_HEIGHT = 64;
const CHIP_WIDTH = 60;
const CHIP_HEIGHT = 32;
const SPRING = { damping: 20, stiffness: 260, mass: 0.8 };

/** Space scrolling content leaves under the bar: the bar sits below the screen, not over it. */
export const DOCKED_CLEARANCE = 28;

/** The chip behind the active tab's icon, growing out from the centre as the tab is chosen. */
function Chip({ focused }: { focused: boolean }) {
  const t = useTokens();
  const shown = useDerivedValue(() => withSpring(focused ? 1 : 0, SPRING), [focused]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ scaleX: 0.4 + 0.6 * shown.value }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: CHIP_WIDTH,
          height: CHIP_HEIGHT,
          borderRadius: 999,
          backgroundColor: t.tabChip,
        },
        style,
      ]}
    />
  );
}

/**
 * Android tab bar: docked along the bottom edge, full width, with the active icon
 * in a pill, as in Material 3 and Luma's Android app.
 */
export function DockedTabBar(props: TabBarProps) {
  const { state } = props;
  const insets = useSafeAreaInsets();
  const t = useTokens();

  return (
    <View
      style={{
        flexDirection: 'row',
        height: BAR_HEIGHT + insets.bottom,
        paddingBottom: insets.bottom,
        backgroundColor: t.dockBar,
        borderTopWidth: 1,
        borderTopColor: t.surfaceBorder,
      }}>
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const colour = focused ? t.ink : t.ink3;
        const Icon = tab.icon;
        return (
          <Pressable
            key={route.key}
            onPress={() => pressTab(props, route, focused)}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.label}
            android_ripple={{ color: 'rgba(255,255,255,0.06)', borderless: true, radius: 40 }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <View
              style={{
                width: CHIP_WIDTH,
                height: CHIP_HEIGHT,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Chip focused={focused} />
              <Icon size={21} color={colour} strokeWidth={focused ? 2.3 : 2} />
            </View>
            <Text
              maxFontSizeMultiplier={TEXT_SCALE.control}
              style={{
                fontFamily: focused ? 'Inter_600SemiBold' : 'Inter_500Medium',
                fontSize: 12,
                color: colour,
              }}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
