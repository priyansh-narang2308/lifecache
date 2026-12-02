import { MissingItem } from '@/components/state-view';
import { Chip } from '@/components/chip';
import { ConfidenceMeter } from '@/components/confidence-meter';
import { ClaimRow } from '@/components/event/claim-row';
import { ConflictCard } from '@/components/event/conflict-card';
import { Section } from '@/components/event/section';
import { BackButton } from '@/components/nav/back-button';
import { ShareButton } from '@/components/nav/share-button';
import { StatusBarScrim } from '@/components/nav/status-bar-scrim';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { formatEventReport } from '@/lib/report';
import { useTimeline } from '@/lib/store';
import { countOf, SOURCES } from '@/lib/sources';
import { longDate } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { band, localClock, type Observation, type Source } from '@lifecache/engine';
import { haptic } from '@/lib/preferences';
import { useLocalSearchParams } from 'expo-router';
import {
  FileStackIcon,
  MapPinIcon,
  ShuffleIcon,
  SparklesIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Pressable, Share, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

const BAND_LABEL = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
} as const;

/** Soft colour wash at the top of the screen, tinted by what the event is mostly made of. */
function HeaderTint({
  colour,
  height,
  offset,
}: {
  colour: string;
  height: number;
  offset: number;
}) {
  const { width } = useWindowDimensions();
  // Lives inside the scroll content (pulled up past its top padding) so it scrolls away with the header.
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: -offset, left: -16, width, height }}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="tint" cx="30%" cy="0%" rx="90%" ry="100%">
            <Stop offset="0" stopColor={colour} stopOpacity={0.32} />
            <Stop offset="0.6" stopColor={colour} stopOpacity={0.08} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#tint)" />
      </Svg>
    </View>
  );
}

/** Luma-style square action tile: icon, count, label. Jumps to its section. */
function ActionTile({
  icon: Icon,
  count,
  label,
  colour,
  onPress,
}: {
  icon: LucideIcon;
  count: number;
  label: string;
  colour: string;
  onPress: () => void;
}) {
  const empty = count === 0;
  return (
    <Pressable
      disabled={empty}
      onPress={() => {
        haptic.selection();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled: empty }}
      accessibilityLabel={`${count} ${label}`}
      className={empty ? 'flex-1 opacity-40' : 'flex-1 active:opacity-70'}>
      <Surface className="items-center gap-1 py-3.5">
        <Icon size={18} color={colour} strokeWidth={2.2} />
        <T className="font-inter-bold text-[18px] leading-6 text-foreground">{count}</T>
        <T variant="meta" className="text-[12.5px] leading-4">
          {label}
        </T>
      </Surface>
    </Pressable>
  );
}

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const { graph, config, dataset } = useTimeline();
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const offsets = React.useRef<Record<string, number>>({});
  const wrapperY = React.useRef(0);

  const event = graph?.events.find((e) => e.id === id);
  if (!graph || !config || !event) {
    return <MissingItem what="event" />;
  }

  const tz = config.utcOffsetMinutes;
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const claims = graph.claims
    .filter((c) => c.eventId === event.id && c.type !== 'presence')
    .sort((a, b) => a.at - b.at);
  const evidence = claims.filter((c) => c.label === 'evidence');
  const inferred = graph.claims
    .filter((c) => c.eventId === event.id && c.label === 'inference')
    .sort((a, b) => a.at - b.at);
  const conflicts = graph.contradictions.filter((x) => x.eventId === event.id);
  const attached = event.observationIds
    .map((oid) => byId.get(oid))
    .filter((o): o is Observation => Boolean(o));
  const place = config.places.find((p) => p.id === event.placeId)?.name;
  const sourceOf = (evidenceIds: string[]) => byId.get(evidenceIds[0] ?? '')?.source;

  // What the event is mostly made of decides the header tint.
  const counts = new Map<Source, number>();
  for (const o of attached) counts.set(o.source, (counts.get(o.source) ?? 0) + 1);
  // The most telling kind of evidence present (a photo says more than a chat line); location and app sessions never tint.
  const TELLING: Source[] = ['photo', 'voice', 'screenshot', 'document', 'message', 'calendar'];
  const dominant = TELLING.find((src) => counts.has(src));
  const majorConflict = conflicts.some(
    (c) => c.type === 'spatial' || c.type === 'temporal' || c.type === 'existence'
  );
  const tint = majorConflict
    ? t.conflict
    : event.kind === 'commute'
      ? t.accent
      : dominant
        ? SOURCES[dominant].colour
        : t.accent;

  const time =
    event.start === event.end
      ? localClock(event.start, tz)
      : `${localClock(event.start, tz)} – ${localClock(event.end, tz)}`;
  // Sections sit inside a wrapper, so their y is relative to it; add the wrapper's own y.
  const remember = (key: string) => (e: { nativeEvent: { layout: { y: number } } }) => {
    offsets.current[key] = e.nativeEvent.layout.y;
  };
  const jumpTo = (key: string) =>
    scroll.current?.scrollTo({
      y: Math.max(0, wrapperY.current + (offsets.current[key] ?? 0) - insets.top - 56),
      animated: true,
    });

  return (
    <View className="flex-1 bg-background">
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 60,
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 40,
        }}>
        <HeaderTint colour={tint} height={360} offset={insets.top + 60} />
        <Animated.View entering={FadeInDown.springify().damping(18)}>
          <View className="flex-row flex-wrap items-center gap-2">
            {majorConflict ? <Chip kind="conflict" label="Conflict" icon={ShuffleIcon} /> : null}
            {event.kind === 'commute' ? (
              <Chip kind="inferred" label="Inferred" icon={SparklesIcon} />
            ) : null}
            <T variant="meta">{longDate(event.start, tz)}</T>
          </View>
          <T variant="title" className="mt-3">
            {event.title}
          </T>
          <T className="mt-1 font-inter-medium text-[17px] text-foreground/80">{time}</T>

          <View className="mt-3 gap-1.5">
            {place && event.kind !== 'commute' && !event.title.includes(place) ? (
              <View className="flex-row items-center gap-2">
                <MapPinIcon size={15} color={t.ink3} strokeWidth={2.2} />
                <T variant="meta" className="text-[15px]">
                  {place}
                </T>
              </View>
            ) : null}
            {event.people.length ? (
              <View className="flex-row items-center gap-2">
                <UsersIcon size={15} color={t.ink3} strokeWidth={2.2} />
                <T variant="meta" className="text-[15px]">
                  with {event.people.join(', ')}
                </T>
              </View>
            ) : null}
            <View className="flex-row items-center gap-2">
              <ConfidenceMeter confidence={event.confidence} />
              <T variant="meta" className="text-[15px]">
                {BAND_LABEL[band(event.confidence)]}
              </T>
            </View>
          </View>
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(80).springify().damping(18)}
          className="mt-6 flex-row gap-2.5">
          <ActionTile
            icon={FileStackIcon}
            count={evidence.length}
            label="Evidence"
            colour={t.ink2}
            onPress={() => jumpTo('evidence')}
          />
          <ActionTile
            icon={SparklesIcon}
            count={inferred.length}
            label="Inferred"
            colour={t.accent}
            onPress={() => jumpTo('inferred')}
          />
          <ActionTile
            icon={ShuffleIcon}
            count={conflicts.length}
            label="Conflicts"
            colour={t.conflict}
            onPress={() => jumpTo('conflicts')}
          />
        </Animated.View>

        <Animated.View
          entering={FadeInDown.delay(160).springify().damping(18)}
          onLayout={(e) => (wrapperY.current = e.nativeEvent.layout.y)}>
          {conflicts.length ? (
            <View className="mt-7" onLayout={remember('conflicts')}>
              <T variant="caption" className="ml-1 uppercase">
                Conflicts
              </T>
              <T variant="meta" className="ml-1 mt-1 text-[13px] leading-[18px]">
                Where the data disagrees, both sides are kept and the choice is explained.
              </T>
              <View className="mt-2 gap-2.5">
                {conflicts.map((c) => (
                  <ConflictCard key={c.id} conflict={c} />
                ))}
              </View>
            </View>
          ) : null}

          {evidence.length ? (
            <Section
              title="What the phone recorded"
              hint="Direct evidence: each line comes from one record with its own timestamp."
              onLayout={remember('evidence')}>
              {evidence.map((c) => (
                <ClaimRow key={c.id} claim={c} source={sourceOf(c.evidenceIds)} tz={tz} />
              ))}
            </Section>
          ) : null}

          {inferred.length ? (
            <Section
              title="What LifeCache inferred"
              hint="Worked out from several records. Each line names the rule behind it."
              kind="inferred"
              onLayout={remember('inferred')}>
              {inferred.map((c) => (
                <ClaimRow key={c.id} claim={c} tz={tz} />
              ))}
            </Section>
          ) : null}

          <Section title="Raw evidence" hint="Everything attached to this event, by source.">
            {[...counts.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([source, n]) => (
                <View key={source} className="flex-row items-center gap-3 py-3">
                  <SourceTile source={source} size={30} />
                  <T className="flex-1 font-inter-medium text-[15px] text-foreground">
                    {countOf(source, n)}
                  </T>
                </View>
              ))}
          </Section>
        </Animated.View>
      </Animated.ScrollView>
      <StatusBarScrim height={insets.top + 14} colour={t.background} scrollY={scrollY} />
      <BackButton />
      <ShareButton
        label="Share event report"
        onPress={() => {
          void Share.share({
            title: event.title,
            message: formatEventReport({
              event,
              graph,
              config,
              synthetic: dataset?.synthetic,
            }),
          });
        }}
      />
    </View>
  );
}
