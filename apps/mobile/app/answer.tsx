import { MomentCard, MomentNumber } from '@/components/answer/moment-card';
import { Narration } from '@/components/answer/narration';
import { Chip } from '@/components/chip';
import { BackButton } from '@/components/nav/back-button';
import { ShareButton } from '@/components/nav/share-button';
import { StatusBarScrim } from '@/components/nav/status-bar-scrim';
import { PillButton } from '@/components/pill-button';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { Rail, reveal } from '@/components/timeline/rail';
import { T } from '@/components/typography';
import { answerSources, ask, dayPhrase } from '@/lib/ask';
import { useDemo, useTimeline } from '@/lib/store';
import { buildBrief, type Brief, type Moment } from '@/lib/moments';
import { useNarration } from '@/lib/narration';
import { useRecent } from '@/lib/recent';
import { formatAnswerReport } from '@/lib/report';
import { countOf } from '@/lib/sources';
import { longDate } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import {
  localClock,
  type Answer,
  type Claim,
  type EngineConfig,
  type ExperienceGraph,
} from '@lifecache/engine';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CalendarIcon,
  ChevronRightIcon,
  HashIcon,
  MapPinIcon,
  SearchXIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Pressable, Share, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** One piece of how the question was understood: the time, a place, a person, a topic. */
function Understood({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  const t = useTokens();
  return (
    <View className="h-7 flex-row items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5">
      <Icon size={13} color={t.ink2} strokeWidth={2.2} />
      <T className="font-inter-medium text-[13px] text-foreground/80">{label}</T>
    </View>
  );
}

function Interpretation({ answer, config }: { answer: Answer; config: EngineConfig }) {
  const q = answer.question;
  const place = (id: string) => config.places.find((p) => p.id === id)?.name.split(',')[0] ?? id;
  return (
    <View
      className="gap-2"
      accessible
      accessibilityLabel={`Understood as: ${[q.window?.label ?? 'any time', ...q.placeIds.map(place), ...q.people, ...q.topics].join(', ')}`}>
      <T variant="caption" className="uppercase">
        Understood as
      </T>
      <View className="flex-row flex-wrap gap-1.5">
        <Understood icon={CalendarIcon} label={q.window?.label ?? 'Any time'} />
        {q.placeIds.map((id) => (
          <Understood key={id} icon={MapPinIcon} label={place(id)} />
        ))}
        {q.excludedPlaceIds.map((id) => (
          <Understood key={id} icon={MapPinIcon} label={`Not ${place(id)}`} />
        ))}
        {q.people.map((p) => (
          <Understood key={p} icon={UsersIcon} label={p} />
        ))}
        {q.topics.map((w) => (
          <Understood key={w} icon={HashIcon} label={w} />
        ))}
      </View>
    </View>
  );
}

/** "Built from 17 records" with the kinds of evidence behind the answer. */
function BuiltFrom({ graph, eventIds }: { graph: ExperienceGraph; eventIds: string[] }) {
  const sources = answerSources(graph, eventIds);
  const total = sources.reduce((n, s) => n + s.count, 0);
  if (!total) return null;
  const named = sources.slice(0, 3).map((s) => countOf(s.source, s.count));
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-row gap-1.5">
        {sources.slice(0, 4).map((s) => (
          <SourceTile key={s.source} source={s.source} size={26} />
        ))}
      </View>
      <T variant="meta" className="flex-1 text-[13.5px] leading-[19px]">
        Built from {total} {total === 1 ? 'record' : 'records'}: {named.join(', ')}
        {sources.length > 3 ? ' and more' : ''}
      </T>
    </View>
  );
}

/** Reconstruction result: how the question was read, what it was built from, and the events it found. */
export default function AnswerScreen() {
  const { q = '' } = useLocalSearchParams<{ q: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const demo = useDemo();
  const recent = useRecent();
  const { graph, config, now, dataset } = useTimeline();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const answer = React.useMemo(
    () => (graph && config && now ? ask(graph, config, now, q) : null),
    [graph, config, now, q]
  );
  const brief = React.useMemo(
    () => (graph && config && answer ? buildBrief(graph, config, answer.eventIds) : null),
    [graph, config, answer]
  );

  const narration = useNarration(answer, graph, config);
  const claims = React.useMemo(() => new Map((graph?.claims ?? []).map((c) => [c.id, c])), [graph]);
  const openClaim = (claim: Claim) =>
    claim.label === 'evidence' && claim.evidenceIds[0]
      ? router.push({ pathname: '/evidence/[id]', params: { id: claim.evidenceIds[0] } })
      : router.push({ pathname: '/why/[id]', params: { id: claim.id } });
  const openMoment = (m: Moment) =>
    m.kind === 'conflict'
      ? router.push({ pathname: '/conflict/[id]', params: { id: m.conflict.id } })
      : openClaim(m.claim);

  // A citation scrolls to the moment card that shows its claim and lights it up; claims
  // without a card of their own (where you were, which plan it was) open directly.
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const briefY = React.useRef(0);
  const momentY = React.useRef(new Map<string, number>());
  const [highlighted, setHighlighted] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(null), 1600);
    return () => clearTimeout(timer);
  }, [highlighted]);
  const cite = (claim: Claim) => {
    const key = brief?.momentOfClaim.get(claim.id);
    const y = key ? momentY.current.get(key) : undefined;
    if (!key || y === undefined) return openClaim(claim);
    scroll.current?.scrollTo({
      y: Math.max(0, briefY.current + y - insets.top - 90),
      animated: true,
    });
    setHighlighted(key);
  };

  // Remember the question once its answer exists.
  const { remember } = recent;
  React.useEffect(() => {
    if (!graph || !answer || !q.trim()) return;
    remember({
      question: q.trim(),
      askedAt: Date.now(),
      when: answer.question.window?.label,
      events: answer.eventIds.length,
      conflicts: graph.contradictions.filter(
        (c) =>
          c.eventId &&
          answer.eventIds.includes(c.eventId) &&
          c.type !== 'physical' &&
          c.type !== 'provenance'
      ).length,
      sources: answerSources(graph, answer.eventIds)
        .filter((s) => s.source !== 'location' && s.source !== 'usage')
        .map((s) => s.source),
    });
  }, [graph, answer, q, remember]);

  if (!graph || !config || !now || !answer) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-background px-8">
        <T variant="headline" className="text-center">
          Nothing to answer from yet
        </T>
        <T className="text-center">
          Load the demo day, or connect your photos in Sources. LifeCache rebuilds it on this phone,
          then answers “{q}”.
        </T>
        <PillButton
          label="Load demo day"
          loading={demo.loading}
          onPress={demo.load}
          className="self-stretch"
        />
        <PillButton
          label="Back"
          kind="ghost"
          onPress={() => router.back()}
          className="self-stretch"
        />
      </View>
    );
  }

  const tz = config.utcOffsetMinutes;
  const demoDay = graph.events[0]!.start;
  const askInstead = `What did I do ${dayPhrase(demoDay, now, tz)}?`;

  return (
    <View className="flex-1 bg-background">
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 64,
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 40,
        }}>
        <Animated.View entering={FadeInDown.springify().damping(18)} className="gap-4">
          <T variant="title" className="text-[26px] leading-[32px]">
            {q}
          </T>
          <Interpretation answer={answer} config={config} />
          {answer.status !== 'nothing-then' ? (
            <BuiltFrom graph={graph} eventIds={answer.eventIds} />
          ) : null}
        </Animated.View>

        {answer.status === 'nothing-then' ? (
          <Surface className="mt-6 gap-3 p-4">
            <View className="flex-row items-center gap-2">
              <SearchXIcon size={17} color={t.ink2} strokeWidth={2.2} />
              <T variant="cardTitle">Nothing recorded then</T>
            </View>
            <T className="text-[15px] leading-[22px]">
              The phone has no records for {answer.question.window?.label ?? 'that time'}. The demo
              day is {longDate(demoDay, tz)}.
            </T>
            <PillButton
              label={askInstead}
              kind="ghost"
              onPress={() => router.replace({ pathname: '/answer', params: { q: askInstead } })}
            />
          </Surface>
        ) : null}

        {answer.status === 'not-found' ? (
          <View className="mt-6 flex-row items-start gap-2.5 rounded-thumb bg-white/[0.05] p-3.5">
            <SearchXIcon size={16} color={t.ink2} strokeWidth={2.2} style={{ marginTop: 2 }} />
            <T className="flex-1 text-[14.5px] leading-[21px]">
              Nothing in the data matches {describeAsk(answer, config)}. Here is everything recorded{' '}
              {answer.question.window ? 'then' : 'that day'}, so you can look for it yourself.
            </T>
          </View>
        ) : null}

        {narration?.sentences.length ? (
          <Animated.View
            entering={FadeInDown.delay(90).springify().damping(18)}
            className="mt-6 gap-2">
            <T variant="caption" className="ml-1 uppercase">
              What happened
            </T>
            <Narration narration={narration} claims={claims} onCite={cite} />
          </Animated.View>
        ) : null}

        {brief?.groups.length ? (
          <View className="mt-7" onLayout={(e) => (briefY.current = e.nativeEvent.layout.y)}>
            <View className="mb-3 flex-row items-center gap-2">
              <Chip kind="neutral" label={`${countMoments(brief)} moments`} />
              <T variant="meta" className="text-[13px]">
                {longDate(brief.groups[0]!.event.start, tz)}
              </T>
            </View>
            <View style={{ paddingLeft: 34 }}>
              <Rail colour={t.rail} />
              {numbered(brief).map((row, i) =>
                row.kind === 'event' ? (
                  <EventHeader
                    key={row.key}
                    title={row.group.event.title}
                    detail={eventDetail(row.group, tz)}
                    onPress={() =>
                      router.push({ pathname: '/event/[id]', params: { id: row.group.event.id } })
                    }
                  />
                ) : (
                  <Animated.View
                    key={row.moment.key}
                    entering={reveal(Math.min(i, 12) + 2)}
                    onLayout={(e) => momentY.current.set(row.moment.key, e.nativeEvent.layout.y)}
                    style={{ marginBottom: 10 }}>
                    <MomentNumber number={row.number} moment={row.moment} />
                    <MomentCard
                      moment={row.moment}
                      number={row.number}
                      tz={tz}
                      photo={photoOf(row.moment, graph)}
                      highlighted={highlighted === row.moment.key}
                      onPress={() => openMoment(row.moment)}
                    />
                  </Animated.View>
                )
              )}
            </View>
          </View>
        ) : null}
      </Animated.ScrollView>
      <StatusBarScrim height={insets.top + 14} colour={t.background} scrollY={scrollY} />
      <BackButton />
      {answer.status !== 'nothing-then' ? (
        <ShareButton
          label="Share answer summary"
          onPress={() => {
            void Share.share({
              title: q,
              message: formatAnswerReport({
                question: q,
                answer,
                brief,
                narration,
                graph,
                config,
                synthetic: dataset?.synthetic,
              }),
            });
          }}
        />
      ) : null}
    </View>
  );
}

/** "“museum”" or "Riverside Cafe": what the question asked about, for the not-found note. */
function describeAsk(answer: Answer, config: EngineConfig): string {
  const q = answer.question;
  const parts = [
    ...q.topics.map((w) => `“${w}”`),
    ...q.placeIds.map((id) => config.places.find((p) => p.id === id)?.name ?? id),
    ...q.people,
  ];
  return parts.length ? parts.join(', ') : 'the question';
}

type Row =
  | { kind: 'event'; key: string; group: Brief['groups'][number] }
  | { kind: 'moment'; moment: Moment; number: number };

/** Event headers and moments in one column, numbered 1…n across the whole answer. */
function numbered(brief: Brief): Row[] {
  let n = 0;
  return brief.groups.flatMap((group): Row[] => [
    { kind: 'event', key: `ev:${group.event.id}`, group },
    ...group.moments.map((moment): Row => ({ kind: 'moment', moment, number: ++n })),
  ]);
}

const countMoments = (brief: Brief) => brief.groups.reduce((n, g) => n + g.moments.length, 0);

function eventDetail(group: Brief['groups'][number], tz: number): string {
  const { event, placeName } = group;
  const span = `${localClock(event.start, tz)}–${localClock(event.end, tz)}`;
  return placeName && event.kind !== 'commute' && !event.title.includes(placeName)
    ? `${span} · ${placeName}`
    : span;
}

/** A photo moment's record, for its thumbnail. */
function photoOf(m: Moment, graph: ExperienceGraph) {
  // Only moments that are the photo; an inference may also cite a geotagged photo as a position.
  if (m.kind !== 'claim' || (m.claim.rule !== 'exif-capture' && m.claim.rule !== 'received-media'))
    return undefined;
  return graph.observations.find((o) => o.id === m.claim.evidenceIds[0]);
}

/** The event a run of moments belongs to, sitting on the rail; opens the full event. */
function EventHeader({
  title,
  detail,
  onPress,
}: {
  title: string;
  detail: string;
  onPress: () => void;
}) {
  const t = useTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}`}
      accessibilityHint="Opens the full event"
      className="-ml-[34px] mb-2.5 mt-1 flex-row items-center gap-2.5 py-1 active:opacity-60">
      <View className="h-[14px] w-[14px] rounded-full border-2 border-background bg-foreground/40" />
      <View className="flex-1">
        <T className="font-inter-semibold text-[15px] text-foreground" numberOfLines={1}>
          {title}
        </T>
        <T variant="meta" className="text-[12.5px]">
          {detail}
        </T>
      </View>
      <ChevronRightIcon size={16} color={t.ink3} />
    </Pressable>
  );
}
