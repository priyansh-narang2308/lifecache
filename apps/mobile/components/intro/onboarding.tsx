import { PillButton } from '@/components/pill-button';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { useDemo } from '@/lib/store';
import { BRAND } from '@/lib/theme';
import { useTokens } from '@/lib/use-tokens';
import { useRouter } from 'expo-router';
import {
  CalendarIcon,
  ImageIcon,
  MapPinIcon,
  MicIcon,
  ShieldCheckIcon,
  type LucideIcon,
} from 'lucide-react-native';
import * as React from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** ① Pieces of a day, each holding part of it. */
function Fragments() {
  const tiles: { icon: LucideIcon; colour: string; left: number; top: number; turn: number }[] = [
    { icon: ImageIcon, colour: BRAND.photo, left: 18, top: 10, turn: -10 },
    { icon: MicIcon, colour: BRAND.voice, left: 150, top: 0, turn: 8 },
    { icon: MapPinIcon, colour: BRAND.place, left: 40, top: 118, turn: 6 },
    { icon: CalendarIcon, colour: BRAND.plan, left: 168, top: 112, turn: -7 },
  ];
  return (
    <View style={{ width: 260, height: 210 }}>
      {tiles.map(({ icon: Icon, colour, left, top, turn }) => (
        <View
          key={colour}
          style={{
            position: 'absolute',
            left,
            top,
            width: 84,
            height: 84,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: `${colour}22`,
            borderWidth: 1,
            borderColor: `${colour}55`,
            transform: [{ rotate: `${turn}deg` }],
          }}>
          <Icon size={32} color={colour} strokeWidth={2} />
        </View>
      ))}
    </View>
  );
}

/** ② The three kinds of card the timeline uses. */
function ThreeKinds() {
  const t = useTokens();
  const cards = [
    { kind: 'evidence', tag: 'Recorded', colour: t.ink2, text: 'Photo at 09:58 in Seminar Hall B' },
    { kind: 'inferred', tag: 'Worked out', colour: t.accent, text: 'You probably arrived around 09:55' },
    { kind: 'conflict', tag: 'In doubt', colour: t.conflict, text: 'Calendar says Room 204; the photos say Seminar Hall B' },
  ] as const;
  return (
    <View className="w-full gap-2.5">
      {cards.map((c) => (
        <Surface key={c.kind} kind={c.kind} className="gap-1 px-4 py-3">
          <T className="font-inter-semibold text-[12px] uppercase tracking-wide" style={{ color: c.colour }}>
            {c.tag}
          </T>
          <T className="text-[15px] leading-[21px] text-foreground">{c.text}</T>
        </Surface>
      ))}
    </View>
  );
}

/** ③ Nothing leaves the phone. */
function StaysHere() {
  const t = useTokens();
  return (
    <View className="items-center gap-4">
      <View
        className="h-24 w-24 items-center justify-center rounded-[28px]"
        style={{ backgroundColor: `${t.ok}1F`, borderWidth: 1, borderColor: `${t.ok}55` }}>
        <ShieldCheckIcon size={44} color={t.ok} strokeWidth={1.8} />
      </View>
      <T className="font-inter-bold text-[30px] leading-9" style={{ color: t.ok }}>
        0 bytes
      </T>
      <T variant="meta" className="-mt-3 text-[14px]">
        leave this phone
      </T>
    </View>
  );
}

const PAGES = [
  {
    art: <Fragments />,
    title: 'Your day is in pieces',
    body: 'Photos, messages, places and plans each hold part of what you did. None of them tells the whole story.',
  },
  {
    art: <ThreeKinds />,
    title: 'LifeCache puts it back together',
    body: 'It rebuilds the day and shows how it knows each part: what was recorded, what it worked out, and where your phone disagrees with itself.',
  },
  {
    art: <StaysHere />,
    title: 'And it stays on your phone',
    body: 'Reading and reasoning happen here. No account, no uploads. You choose each source: LifeCache asks for one permission at a time, when you connect it, and you can switch any off later.',
  },
];

/**
 * First-launch onboarding: three cards you swipe through, ending with a choice between
 * the demo day and your own data. Drawn over the app after the launch animation.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const demo = useDemo();
  const t = useTokens();
  const pager = React.useRef<ScrollView>(null);
  const [page, setPage] = React.useState(0);
  const last = page === PAGES.length - 1;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  const next = () => {
    pager.current?.scrollTo({ x: (page + 1) * width, animated: true });
    setPage(page + 1); // Android doesn't always report the end of a programmatic scroll
  };

  // Android back goes to the previous card; on the first card it leaves the app as usual.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (page === 0) return false;
      pager.current?.scrollTo({ x: (page - 1) * width, animated: true });
      setPage(page - 1);
      return true;
    });
    return () => sub.remove();
  }, [page, width]);

  const tryDemo = async () => {
    if (demo.loaded) demo.show();
    else await demo.load();
    onDone();
    router.navigate('/');
  };
  const connect = () => {
    onDone();
    router.navigate('/sources');
  };

  return (
    // Opaque from the first frame (no fade in), so the app never shows through on the hand-off
    // from the launch animation, which shares this background colour.
    <Animated.View
      exiting={FadeOut.duration(240)}
      style={[StyleSheet.absoluteFill, { backgroundColor: t.background, zIndex: 100 }]}>
      <View style={{ height: insets.top + 52, paddingTop: insets.top + 8 }} className="items-end px-5">
        {!last ? (
          <Pressable onPress={onDone} accessibilityRole="button" hitSlop={12} className="px-2 py-2 active:opacity-60">
            <T variant="meta" className="text-[15px]">
              Skip
            </T>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        className="flex-1">
        {PAGES.map((p) => (
          <View key={p.title} style={{ width }} className="flex-1 px-7">
            <View className="flex-1 items-center justify-center">{p.art}</View>
            <View className="gap-3 pb-6">
              <T className="font-inter-bold text-[28px] leading-[34px] tracking-tight">{p.title}</T>
              <T className="text-[16px] leading-[24px] text-foreground/70">{p.body}</T>
            </View>
          </View>
        ))}
      </ScrollView>

      <View className="gap-5 px-6" style={{ paddingBottom: insets.bottom + 16 }}>
        <View className="flex-row justify-center gap-2" accessibilityLabel={`Card ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((p, i) => (
            <View
              key={p.title}
              className="h-2 rounded-full"
              style={{ width: i === page ? 22 : 8, backgroundColor: i === page ? t.ink : 'rgba(255,255,255,0.2)' }}
            />
          ))}
        </View>
        {last ? (
          <View className="gap-2.5">
            <PillButton label="Try the demo day" onPress={tryDemo} loading={demo.loading} />
            <PillButton label="Connect my own data" kind="ghost" onPress={connect} />
          </View>
        ) : (
          <PillButton label="Continue" onPress={next} />
        )}
      </View>
    </Animated.View>
  );
}
