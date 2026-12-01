import { TEXT_SCALE } from '@/components/typography';
import { PETAL_COLOURS, PETAL_PATH } from '@/components/brand/spark';
import { BRAND } from '@/lib/theme';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { haptic, preferences } from '@/lib/preferences';
import * as React from 'react';
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

/**
 * First-launch animation (docs/design/logo-concepts.html):
 *   0.00 s  soft colour blooms fade in and keep drifting
 *   0.25 s  four tilted fragments spring in: photo, voice note, chat, place
 *   1.05 s  they straighten, shrink and fly to the centre
 *   1.30 s  the spark's four petals pop out — gather chime + light haptic
 *   1.45 s  the spark settles with a small overshoot
 *   1.65 s  "lifecache", the tagline, then "Get started" rise in
 * With Reduce Motion on, everything simply fades in.
 */

const BG = '#0E0E10';
const DESIGN_W = 390;
const DESIGN_H = 844;
const SPARK = 92;
const CONTACT_MS = 1300;

const GATHER_EASE = Easing.bezier(0.6, 0, 0.4, 1);
const RISE_EASE = Easing.bezier(0.2, 0.9, 0.3, 1);

type Fragment = {
  key: string;
  left: number;
  top: number;
  from: [number, number];
  r0: number;
  r1: number;
  delay: number;
  background: string;
  border?: string;
  content: React.ReactNode;
};

const FRAGMENTS: Fragment[] = [
  {
    key: 'photo',
    left: 34,
    top: 150,
    from: [-140, -60],
    r0: -30,
    r1: -10,
    delay: 250,
    background: '#FFFFFF',
    content: (
      <Svg width={84} height={84}>
        <Defs>
          <LinearGradient id="photo" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FF9A8B" />
            <Stop offset="1" stopColor="#FF6A88" />
          </LinearGradient>
        </Defs>
        <Rect width={84} height={84} rx={14} fill="url(#photo)" />
        <Circle cx={62} cy={22} r={9} fill="#FFF3D6" opacity={0.9} />
        <Path d="M0 70 L26 44 L44 62 L58 50 L84 74 L84 84 L0 84 Z" fill="#FFFFFF" opacity={0.35} />
      </Svg>
    ),
  },
  {
    key: 'voice',
    left: 252,
    top: 170,
    from: [140, -40],
    r0: 25,
    r1: 9,
    delay: 350,
    background: '#1C1C21',
    border: 'rgba(255,255,255,0.10)',
    content: (
      <Svg width={70} height={40}>
        {[8, 20, 32, 16, 26, 12, 22, 10].map((h, i) => (
          <Rect key={i} x={2 + i * 8} y={20 - h / 2} width={4} height={h} rx={2} fill="#B48CFF" />
        ))}
      </Svg>
    ),
  },
  {
    key: 'chat',
    left: 46,
    top: 420,
    from: [-120, 120],
    r0: -20,
    r1: 7,
    delay: 450,
    background: '#DCF8C6',
    content: (
      <View style={{ width: 76, gap: 7 }}>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#86B86F', width: '70%' }} />
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#A7CF92' }} />
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#A7CF92', width: '55%' }} />
      </View>
    ),
  },
  {
    key: 'place',
    left: 242,
    top: 440,
    from: [130, 110],
    r0: 28,
    r1: -8,
    delay: 550,
    background: '#20302B',
    content: (
      <Svg width={44} height={54} viewBox="0 0 24 30">
        <Path
          d="M12 1C6 1 1.5 5.6 1.5 11.3 1.5 19 12 28 12 28s10.5-9 10.5-16.7C22.5 5.6 18 1 12 1z"
          fill="#3DD6B0"
        />
        <Circle cx={12} cy={11} r={4} fill="#20302B" />
      </Svg>
    ),
  },
];

function Bloom({
  size,
  colour,
  left,
  top,
  delay,
  reduce,
}: {
  size: number;
  colour: string;
  left: number;
  top: number;
  delay: number;
  reduce: boolean;
}) {
  const opacity = useSharedValue(reduce ? 0.55 : 0);
  const drift = useSharedValue(0);
  React.useEffect(() => {
    if (reduce) return;
    opacity.value = withDelay(
      delay,
      withTiming(0.55, { duration: 1200, easing: Easing.out(Easing.quad) })
    );
    drift.value = withDelay(
      1200,
      withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true)
    );
  }, [delay, drift, opacity, reduce]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: drift.value * 18 },
      { translateY: drift.value * -14 },
      { scale: 1 + drift.value * 0.08 },
    ],
  }));
  const id = `bloom-${colour.slice(1)}`;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left, top, width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colour} stopOpacity={0.9} />
            <Stop offset="0.45" stopColor={colour} stopOpacity={0.35} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function FragmentCard({
  f,
  sx,
  sy,
  centre,
  reduce,
  index,
}: {
  f: Fragment;
  sx: number;
  sy: number;
  centre: { x: number; y: number };
  reduce: boolean;
  index: number;
}) {
  const enter = useSharedValue(0);
  const gather = useSharedValue(0);
  const left = f.left * sx;
  const top = f.top * sy;
  const dx = centre.x - (left + 52);
  const dy = centre.y - (top + 64);

  React.useEffect(() => {
    if (reduce) return;
    enter.value = withDelay(f.delay, withSpring(1, { damping: 11, stiffness: 120, mass: 0.8 }));
    gather.value = withDelay(
      1050 + index * 50,
      withTiming(1, { duration: 450, easing: GATHER_EASE })
    );
  }, [enter, f.delay, gather, index, reduce]);

  // Only plain numbers may cross into the UI-thread worklet (not `f`, which holds React elements).
  const [fromX, fromY] = f.from;
  const { r0, r1 } = f;
  const style = useAnimatedStyle(() => {
    const e = enter.value;
    const g = gather.value;
    return {
      opacity: Math.min(1, e * 1.4) * (1 - g),
      transform: [
        { translateX: interpolate(e, [0, 1], [fromX, 0]) + dx * g },
        { translateY: interpolate(e, [0, 1], [fromY, 0]) + dy * g },
        { rotate: `${interpolate(e, [0, 1], [r0, r1]) * (1 - g)}deg` },
        { scale: interpolate(e, [0, 1], [0.8, 1]) * (1 - 0.82 * g) },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left,
          top,
          width: 104,
          height: 128,
          borderRadius: 20,
          backgroundColor: f.background,
          borderWidth: f.border ? 1 : 0,
          borderColor: f.border,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.4,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 18 },
          elevation: 12,
        },
        style,
      ]}>
      {f.content}
    </Animated.View>
  );
}

function Petal({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.5),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.2, 1]) }],
  }));
  return (
    <Animated.View
      style={[{ position: 'absolute', left: 0, top: 0, width: SPARK, height: SPARK }, style]}>
      <Svg width={SPARK} height={SPARK} viewBox="-44 -44 88 88">
        <Path d={PETAL_PATH} fill={PETAL_COLOURS[index]} transform={`rotate(${index * 90})`} />
      </Svg>
    </Animated.View>
  );
}

function Rise({
  delay,
  reduce,
  children,
}: {
  delay: number;
  reduce: boolean;
  children: React.ReactNode;
}) {
  const p = useSharedValue(reduce ? 1 : 0);
  React.useEffect(() => {
    if (!reduce) p.value = withDelay(delay, withTiming(1, { duration: 550, easing: RISE_EASE }));
  }, [delay, p, reduce]);
  const style = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 14 }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function GetStarted({ onPress }: { onPress: () => void }) {
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 - pressed.value * 0.02 }], opacity: 1 - pressed.value * 0.08 }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (pressed.value = withTiming(1, { duration: 90 }))}
      onPressOut={() => (pressed.value = withTiming(0, { duration: 160 }))}
      accessibilityRole="button"
      accessibilityLabel="Get started">
      <Animated.View style={[styles.cta, style]}>
        <Text maxFontSizeMultiplier={TEXT_SCALE.label} style={styles.ctaText}>
          Get started
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** The bright centre point where the four kinds of evidence meet. */
function CentreDot({ progress }: { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: progress.value, transform: [{ scale: progress.value }] }));
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  cta: { height: 54, borderRadius: 999, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: 'Inter_600SemiBold', fontSize: 17, color: BG },
  dot: { position: 'absolute', left: SPARK / 2 - 4.5, top: SPARK / 2 - 4.5, width: 9, height: 9, borderRadius: 5, backgroundColor: '#FFFFFF' },
});

export function LaunchAnimation({
  onDone,
  fadeOut = true,
}: {
  onDone: () => void;
  /** Fade to the app. Off when the onboarding cards follow, so the app never shows between them. */
  fadeOut?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const sx = width / DESIGN_W;
  const sy = height / DESIGN_H;
  const centre = { x: width / 2, y: height * 0.42 };

  const petals = [
    useSharedValue(reduce ? 1 : 0),
    useSharedValue(reduce ? 1 : 0),
    useSharedValue(reduce ? 1 : 0),
    useSharedValue(reduce ? 1 : 0),
  ];
  const dot = useSharedValue(reduce ? 1 : 0);
  const sparkTurn = useSharedValue(reduce ? 0 : -45);
  const sparkScale = useSharedValue(1);
  const screen = useSharedValue(reduce ? 0 : 1);

  const chime = useAudioPlayer(require('@/assets/sounds/gather.wav'));

  React.useEffect(() => {
    // A UI sound: never interrupt the user's music, and stay quiet in silent mode.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(
      () => {}
    );

    if (reduce) {
      screen.value = withTiming(1, { duration: 300 });
      return;
    }
    petals.forEach((p, i) => {
      p.value = withDelay(1250 + i * 50, withSpring(1, { damping: 10, stiffness: 180 }));
    });
    dot.value = withDelay(CONTACT_MS + 80, withSpring(1, { damping: 8, stiffness: 220 }));
    sparkTurn.value = withDelay(1450, withSpring(0, { damping: 9, stiffness: 110 }));
    sparkScale.value = withDelay(
      1450,
      withSequence(
        withTiming(1.12, { duration: 200 }),
        withSpring(1, { damping: 10, stiffness: 160 })
      )
    );

    const contact = setTimeout(() => {
      if (preferences().sound) {
        chime.seekTo(0);
        chime.play();
      }
      haptic.light();
    }, CONTACT_MS);
    return () => clearTimeout(contact);
    // Runs once on mount; shared values and the player are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sparkStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${sparkTurn.value}deg` }, { scale: sparkScale.value }],
  }));
  const screenStyle = useAnimatedStyle(() => ({ opacity: screen.value }));

  const finish = () => {
    if (!fadeOut) return onDone();
    screen.value = withTiming(0, { duration: 260 });
    setTimeout(onDone, 280);
  };

  // Android back acts like "Get started" rather than leaving the app behind the animation.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      finish();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { backgroundColor: BG, zIndex: 100 }, screenStyle]}>
      <Bloom
        size={300 * sx}
        colour={BRAND.bloomViolet}
        left={-70 * sx}
        top={120 * sy}
        delay={0}
        reduce={reduce}
      />
      <Bloom
        size={280 * sx}
        colour={BRAND.bloomCoral}
        left={width - 200 * sx}
        top={260 * sy}
        delay={120}
        reduce={reduce}
      />
      <Bloom
        size={240 * sx}
        colour={BRAND.bloomAmber}
        left={70 * sx}
        top={470 * sy}
        delay={240}
        reduce={reduce}
      />

      {FRAGMENTS.map((f, i) => (
        <FragmentCard key={f.key} f={f} sx={sx} sy={sy} centre={centre} reduce={reduce} index={i} />
      ))}

      <Animated.View
        style={[
          {
            position: 'absolute',
            left: centre.x - SPARK / 2,
            top: centre.y - SPARK / 2,
            width: SPARK,
            height: SPARK,
          },
          sparkStyle,
        ]}>
        {petals.map((p, i) => (
          <Petal key={i} index={i} progress={p} />
        ))}
        <CentreDot progress={dot} />
      </Animated.View>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: centre.y + SPARK / 2 + 22,
          alignItems: 'center',
        }}>
        <Rise delay={1650} reduce={reduce}>
          <Text
            allowFontScaling={false}
            style={{
              fontFamily: 'Inter_600SemiBold',
              fontSize: 40,
              letterSpacing: -1.4,
              color: '#FFFFFF',
            }}>
            lifecache
          </Text>
        </Rise>
        <Rise delay={1800} reduce={reduce}>
          <Text
            maxFontSizeMultiplier={TEXT_SCALE.label}
            style={{
              fontFamily: 'Inter_400Regular',
              fontSize: 16,
              lineHeight: 24,
              color: 'rgba(255,255,255,0.64)',
              marginTop: 10,
              textAlign: 'center',
            }}>
            Your phone remembers.{'\n'}LifeCache shows how.
          </Text>
        </Rise>
      </View>

      <View style={{ position: 'absolute', left: 24, right: 24, bottom: 54 * sy }}>
        <Rise delay={2000} reduce={reduce}>
          <GetStarted onPress={finish} />
          <Text
            maxFontSizeMultiplier={TEXT_SCALE.label}
            style={{
              fontFamily: 'Inter_500Medium',
              fontSize: 13,
              color: 'rgba(255,255,255,0.55)', // 4.5:1 at least, over the blooms too
              textAlign: 'center',
              marginTop: 12,
            }}>
            Everything stays on this phone
          </Text>
        </Rise>
      </View>
    </Animated.View>
  );
}
