import { Spark } from '@/components/brand/spark';
import { Chip } from '@/components/chip';
import { PillButton } from '@/components/pill-button';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { useDemo, useTimeline } from '@/lib/store';
import { useRecent } from '@/lib/recent';
import { longDate } from '@/lib/timeline';
import type { Source } from '@lifecache/engine';
import { useRouter } from 'expo-router';
import { CheckIcon, EyeIcon, FlaskConicalIcon, RotateCcwIcon } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

const DEMO_SOURCES: Source[] = [
  'photo',
  'screenshot',
  'voice',
  'location',
  'calendar',
  'message',
  'usage',
  'document',
];

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View className="flex-1 rounded-thumb px-3 py-3 bg-white/[0.04]">
      <T className="font-inter-bold text-[22px] leading-7 text-foreground">{value}</T>
      <T variant="meta" className="text-[13px]">
        {label}
      </T>
    </View>
  );
}

export function DemoDayCard() {
  const demo = useDemo();
  const recent = useRecent();
  // Starting the demo over deletes it, the answers given about it and the questions asked.
  const reset = () => {
    demo.clear();
    recent.clearAll();
  };
  const router = useRouter();
  const timeline = useTimeline();

  if (demo.loaded && !demo.shown) {
    return (
      <Surface className="mt-5 gap-3 p-5">
        <View className="flex-row items-center justify-between">
          <Chip kind="neutral" label="Synthetic demo" icon={FlaskConicalIcon} />
          <Spark size={26} />
        </View>
        <T className="text-[15px] leading-[22px]">
          The demo day is still here. Your timeline now shows your phone's own data.
        </T>
        <View className="gap-2.5">
          <PillButton label="Show the demo day" kind="ghost" icon={EyeIcon} onPress={demo.show} />
          <PillButton label="Delete the demo day" kind="ghost" icon={RotateCcwIcon} onPress={reset} />
        </View>
      </Surface>
    );
  }

  const graph = demo.shown ? timeline.graph : null;
  if (!graph || !timeline.config) {
    return (
      <Surface className="mt-5 gap-4 p-5">
        <View className="flex-row items-center justify-between">
          <Chip kind="neutral" label="Synthetic demo" icon={FlaskConicalIcon} />
          <Spark size={26} />
        </View>
        <View className="gap-1.5">
          <T variant="headline">Try a demo day</T>
          <T className="text-[15px] leading-[22px]">
            A college presentation day: 115 pieces of phone evidence with 7 hidden problems in them.
            LifeCache rebuilds it right here, on this phone.
          </T>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {DEMO_SOURCES.map((s) => (
            <SourceTile key={s} source={s} size={30} />
          ))}
        </View>
        <PillButton label="Load demo day" loading={demo.loading} onPress={demo.load} />
        <T variant="meta" className="text-center text-[13px]">
          Not a real person's data. Nothing is uploaded.
        </T>
      </Surface>
    );
  }

  const tz = timeline.config.utcOffsetMinutes;
  const evidence = graph.observations.filter((o) => o.source !== 'location').length;
  const readings = graph.observations.length - evidence;
  const date = graph.events[0] ? longDate(graph.events[0].start, tz) : '';

  return (
    <Animated.View entering={FadeIn.duration(250)}>
      <Surface className="mt-5 gap-4 p-5">
        <View className="flex-row items-center justify-between">
          <Chip kind="ok" label="Demo day loaded" icon={CheckIcon} />
          <Spark size={26} />
        </View>
        <Animated.View entering={FadeInDown.delay(60).springify().damping(18)} className="gap-1.5">
          <T variant="headline">{date}, rebuilt</T>
          <T className="text-[15px] leading-[22px]">
            {evidence} pieces of evidence and {readings} location readings, turned into a timeline
            you can check.
          </T>
        </Animated.View>
        <Animated.View
          entering={FadeInDown.delay(120).springify().damping(18)}
          className="flex-row gap-2">
          <Stat value={String(graph.events.length)} label="events" />
          <Stat value={String(graph.claims.length)} label="claims" />
          <Stat value={String(graph.contradictions.length)} label="conflicts" />
        </Animated.View>
        <T variant="meta" className="text-[13px]">
          Rebuilt on this phone in {Math.max(1, Math.round(timeline.reconstructMs ?? 0))} ms · nothing
          uploaded
        </T>
        <View className="gap-2.5">
          <PillButton label="View timeline" onPress={() => router.navigate('/days')} />
          <PillButton label="Reset" kind="ghost" icon={RotateCcwIcon} onPress={reset} />
        </View>
      </Surface>
    </Animated.View>
  );
}
