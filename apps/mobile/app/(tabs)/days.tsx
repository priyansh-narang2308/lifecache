import { Spark } from '@/components/brand/spark';
import { Chip } from '@/components/chip';
import { useTabBarClearance } from '@/components/nav/tab-bar';
import { PillButton } from '@/components/pill-button';
import { DayMap } from '@/components/map/day-map';
import { DayPartPill } from '@/components/timeline/day-part-pill';
import { DayStrip } from '@/components/timeline/day-strip';
import { Dot, Rail, reveal } from '@/components/timeline/rail';
import { EventCard } from '@/components/timeline/event-card';
import { ToneFilterBar } from '@/components/timeline/tone-filter-bar';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { buildDayMap } from '@/lib/day-map';
import { useDemo, useSources, useTimeline } from '@/lib/store';
import {
  buildTimeline,
  countDayTones,
  dayStart,
  daysWithEvents,
  eventSpokenLabel,
  eventsOn,
  filterDayParts,
  longDate,
  shortDate,
  type DayPart,
  type ToneFilter,
} from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { localClock } from '@lifecache/engine';
import { useRouter } from 'expo-router';
import { CameraIcon, FlaskConicalIcon, SmartphoneIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, SectionList, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function EmptyState({ phone }: { phone: boolean }) {
  const demo = useDemo();
  const { connect, syncing } = useSources();
  if (phone) {
    return (
      <View className="flex-1 items-center justify-center gap-4 px-8">
        <Spark size={52} />
        <View className="items-center gap-1.5">
          <T variant="headline">Nothing to rebuild yet</T>
          <T className="text-center text-[15px] leading-[22px]">
            Your sources are connected, but they hold nothing from the last 30 days. New photos and
            screenshots show up here the next time you open LifeCache.
          </T>
        </View>
        <PillButton label="Load demo day" kind="ghost" loading={demo.loading} onPress={demo.load} className="self-stretch" />
      </View>
    );
  }
  return (
    <View className="flex-1 items-center justify-center gap-4 px-8">
      <Spark size={52} />
      <View className="items-center gap-1.5">
        <T variant="headline">No day rebuilt yet</T>
        <T className="text-center text-[15px] leading-[22px]">
          Load the demo day to see how LifeCache turns scattered phone evidence into a timeline you
          can check, or start with your own photos.
        </T>
      </View>
      <View className="gap-2.5 self-stretch">
        <PillButton label="Load demo day" loading={demo.loading} onPress={demo.load} />
        <PillButton
          label="Use my photos"
          kind="ghost"
          icon={CameraIcon}
          loading={syncing?.id === 'photos'}
          onPress={() => connect('photos')}
        />
      </View>
    </View>
  );
}

type Row = { item: DayPart['events'][number]; order: number; first: boolean };
type Section = { part: DayPart; data: Row[] };

/** Rows that rise in when a day opens; later rows appear as you scroll, without a delay. */
const REVEALED = 8;

export default function DaysScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const router = useRouter();
  const t = useTokens();
  const { graph, config, dataset, reconstructMs } = useTimeline();
  const tz = config?.utcOffsetMinutes ?? 0;

  // One day at a time; the newest day with events unless the user picked another.
  const days = React.useMemo(() => (graph ? daysWithEvents(graph, tz) : []), [graph, tz]);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<ToneFilter>('all');
  const day = picked && days.includes(picked) ? picked : days[days.length - 1];
  const dayEvents = React.useMemo(
    () => (graph && day ? eventsOn(graph, day, tz) : []),
    [graph, day, tz]
  );

  const parts = React.useMemo<DayPart[]>(
    () => (graph && config && day ? buildTimeline(graph, config, dayEvents, dayStart(day, tz)) : []),
    [graph, config, dayEvents, day, tz]
  );
  const toneCounts = React.useMemo(() => countDayTones(parts), [parts]);
  const visibleParts = React.useMemo(() => filterDayParts(parts, filter), [parts, filter]);
  const dayMap = React.useMemo(
    () => (graph && config ? buildDayMap(graph, config, dayEvents) : null),
    [graph, config, dayEvents]
  );
  const sections = React.useMemo<Section[]>(() => {
    let order = 0;
    return visibleParts.map((part) => ({
      part,
      data: part.events.map((item, i) => ({ item, order: order++, first: i === 0 })),
    }));
  }, [visibleParts]);

  // "12 pieces of evidence and 40 location readings", leaving out whichever is none.
  const builtFrom = React.useMemo(() => {
    if (!graph) return '';
    const sourceOf = new Map(graph.observations.map((o) => [o.id, o.source]));
    const records = new Set(dayEvents.flatMap((e) => e.observationIds));
    const readings = [...records].filter((id) => sourceOf.get(id) === 'location').length;
    const evidence = records.size - readings;
    return [
      evidence ? `${evidence} ${evidence === 1 ? 'piece' : 'pieces'} of evidence` : '',
      readings ? `${readings} location ${readings === 1 ? 'reading' : 'readings'}` : '',
    ]
      .filter(Boolean)
      .join(' and ');
  }, [graph, dayEvents]);

  if (!graph || !config || !dayMap || !dayEvents.length) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
        <EmptyState phone={dataset?.synthetic === false} />
      </View>
    );
  }

  const from = dayStart(day!, tz);
  // Noon on the chosen day, for its date (its first event may have started the day before).
  const noon = from + 12 * 3_600_000;
  // A stay running past midnight ends this day's part at 23:59.
  const lastMinute = from + 86_400_000 - 60_000;
  const conflictCount = parts.reduce(
    (n, p) => n + p.events.reduce((m, e) => m + e.conflicts.length + e.notes.length, 0),
    0
  );

  const header = (
    <View className="pb-2">
      <View className="flex-row items-center justify-between">
        {dataset?.synthetic ? (
          <Chip kind="neutral" label="Demo day · synthetic" icon={FlaskConicalIcon} />
        ) : (
          <Chip kind="neutral" label="Your phone" icon={SmartphoneIcon} />
        )}
        <T variant="meta">{shortDate(noon, tz)}</T>
      </View>
      {days.length > 1 ? (
        <View className="-mx-4 mt-3">
          <DayStrip days={days} selected={day!} onSelect={setPicked} />
        </View>
      ) : null}
      <T variant="title" className="mt-3">
        {longDate(noon, tz)}
      </T>
      <T className="mt-2 text-[15px] leading-[22px]">
        {dayEvents.length} {dayEvents.length === 1 ? 'event' : 'events'} rebuilt from{' '}
        {builtFrom || 'its records'}.
        {conflictCount
          ? ` ${conflictCount} ${conflictCount === 1 ? 'problem' : 'problems'} in the data ${conflictCount === 1 ? 'was' : 'were'} caught and explained.`
          : ''}
      </T>
      {dayMap.places.length ? (
        <View className="mt-4">
          <DayMap map={dayMap} />
        </View>
      ) : null}
      <View className="mt-4">
        <ToneFilterBar selected={filter} counts={toneCounts} onSelect={setFilter} />
      </View>
      <T variant="meta" className="mt-3 text-[13px]">
        Rebuilt on this phone in {Math.max(1, Math.round(reconstructMs ?? 0))} ms · nothing uploaded
      </T>
    </View>
  );

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* Virtualised: a long day, or many of them, renders only what is on screen. */}
      <SectionList<Row, Section>
        key={day}
        sections={sections}
        keyExtractor={(row) => row.item.event.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled
        renderSectionHeader={({ section: { part } }) => (
          <DayPartPill
            label={part.label}
            range={`${localClock(part.from, tz)} – ${localClock(Math.min(part.events[part.events.length - 1]!.event.end, lastMinute), tz)}`}
          />
        )}
        renderItem={({ item: { item, order, first } }) => (
          // The rail runs through every row, so it reads as one line down each part of the day.
          <View style={{ paddingLeft: 22, paddingBottom: 12 }}>
            <Rail colour={t.rail} top={first ? 6 : 0} />
            <Animated.View entering={order < REVEALED ? reveal(order) : undefined}>
              <Dot tone={item.tone} />
              <Pressable
                onPress={() => router.push({ pathname: '/event/[id]', params: { id: item.event.id } })}
                accessibilityRole="button"
                accessibilityLabel={eventSpokenLabel(item, tz, from)}
                accessibilityHint="Opens the event's evidence, inferences and conflicts"
                className="active:opacity-80">
                <EventCard item={item} tz={tz} dayFrom={from} />
              </Pressable>
            </Animated.View>
          </View>
        )}
        renderSectionFooter={() => <View style={{ height: 6 }} />}
        ListEmptyComponent={
          <Surface className="mt-4 gap-3 p-4">
            <T variant="cardTitle">No matching events</T>
            <T className="text-[14.5px] leading-[21px]">
              Nothing on {shortDate(noon, tz)} matches the {filter} filter.
            </T>
            <PillButton label="Show all events" kind="ghost" onPress={() => setFilter('all')} />
          </Surface>
        }
        initialNumToRender={REVEALED}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 16, paddingBottom: clearance }}
      />
    </View>
  );
}
