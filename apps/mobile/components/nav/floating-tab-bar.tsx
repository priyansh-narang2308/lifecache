import { TEXT_SCALE } from '@/components/typography';
import { Frosted } from '@/components/frosted';
import { useTokens } from '@/lib/use-tokens';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pressTab, TABS, type TabBarProps } from './tabs';

const TAB_WIDTH = 74;
const TAB_HEIGHT = 50;
const PADDING = 6;
const SPRING = { damping: 18, stiffness: 220, mass: 0.9 };

/** Space scrolling content leaves under the bar (on top of the bottom safe area). */
export const FLOATING_CLEARANCE = 110;

/**
 * iPhone tab bar: a frosted pill hovering above the content, with a soft chip that
 * springs to the active tab.
 */
export function FloatingTabBar(props: TabBarProps) {
  const { state } = props;
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const x = useSharedValue(state.index * TAB_WIDTH);

  React.useEffect(() => {
    x.value = withSpring(state.index * TAB_WIDTH, SPRING);
  }, [state.index, x]);

  const chip = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: Math.max(insets.bottom, 12) + 2,
        alignItems: 'center',
      }}>
      <View
        style={{
          borderRadius: 999,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.08)',
        }}>
        <Frosted intensity={40} fill={t.tabBar} style={{ flexDirection: 'row', padding: PADDING }}>
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: PADDING,
                top: PADDING,
                width: TAB_WIDTH,
                height: TAB_HEIGHT,
                borderRadius: 999,
                backgroundColor: t.tabChip,
              },
              chip,
            ]}
          />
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
                style={{
                  width: TAB_WIDTH,
                  height: TAB_HEIGHT,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                }}>
                <Icon size={20} color={colour} strokeWidth={focused ? 2.3 : 2} />
                <Text
                  maxFontSizeMultiplier={TEXT_SCALE.control}
                  style={{ fontFamily: 'Inter_600SemiBold', fontSize: 10.5, color: colour }}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </Frosted>
      </View>
    </View>
  );
}
