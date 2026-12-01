import { AskBar } from '@/components/ask/ask-bar';
import { Wordmark } from '@/components/brand/wordmark';
import { PillButton } from '@/components/pill-button';
import { Screen } from '@/components/screen';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { dayPhrase, suggestions } from '@/lib/ask';
import { useDemo, useTimeline } from '@/lib/store';
import { useRecent, type RecentQuestion } from '@/lib/recent';
import { longDate } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { localClock } from '@lifecache/engine';
import { useRouter } from 'expo-router';
import {
  ChevronRightIcon,
  ClockIcon,
  FlaskConicalIcon,
  SettingsIcon,
  ShuffleIcon,
  SparklesIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

function Suggestion({ text, onPress }: { text: string; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ask: ${text}`}
      className="min-h-10 max-w-full flex-row items-center gap-2 rounded-full bg-accent/10 px-3.5 py-2 active:opacity-70">
      <SparklesIcon size={14} color={t.accent} strokeWidth={2.2} />
      {/* Wraps instead of running off screen at large text sizes. */}
      <T className="shrink font-inter-medium text-[14.5px] text-foreground">{text}</T>
    </Pressable>
  );
}

function RecentCard({ item, onPress }: { item: RecentQuestion; onPress: () => void }) {
  const t = useTokens();
  const facts = [item.when, `${item.events} ${item.events === 1 ? 'event' : 'events'}`]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ask again: ${item.question}. ${facts}`}
      className="active:opacity-80">
      <Surface className="flex-row items-center gap-3 p-4">
        <View className="flex-1 gap-1.5">
          <T variant="cardTitle" numberOfLines={2}>
            {item.question}
          </T>
          <View className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <T variant="meta" className="text-[13px]">
              {facts}
            </T>
            {item.conflicts ? (
              <View className="flex-row items-center gap-1">
                <ShuffleIcon size={12} color={t.conflict} strokeWidth={2.4} />
                <T className="font-inter-semibold text-[12.5px] text-conflict">
                  {item.conflicts} {item.conflicts === 1 ? 'conflict' : 'conflicts'}
                </T>
              </View>
            ) : null}
          </View>
        </View>
        <View className="flex-row gap-1">
          {item.sources.slice(0, 3).map((s) => (
            <SourceTile key={s} source={s} size={24} />
          ))}
        </View>
        <ChevronRightIcon size={16} color={t.ink3} />
      </Surface>
    </Pressable>
  );
}

export default function AskScreen() {
  const router = useRouter();
  const t = useTokens();
  const demo = useDemo();
  const recent = useRecent();
  const { graph, config, now, dataset } = useTimeline();

  const offered = React.useMemo(
    () => (graph && config && now ? suggestions(graph, config, now) : []),
    [graph, config, now]
  );
  const askAbout = (q: string) => router.push({ pathname: '/answer', params: { q } });
  const today = now ?? Date.now();
  const tz = config?.utcOffsetMinutes ?? -new Date().getTimezoneOffset();

  return (
    <Screen keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <View className="flex-row items-center justify-between">
        <Wordmark size={26} />
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={10}
          className="h-10 w-10 items-center justify-center rounded-full active:bg-white/[0.08]">
          <SettingsIcon size={22} color={t.ink} strokeWidth={2} />
        </Pressable>
      </View>
      <T variant="title" className="mt-5">
        Ask
      </T>
      <T variant="meta" className="mt-0.5">
        {longDate(today, tz)}
      </T>

      <View className="mt-5">
        <AskBar onAsk={askAbout} />
      </View>

      {graph && now && dataset?.synthetic ? (
        <View className="ml-1 mt-2.5 flex-row items-center gap-1.5">
          <FlaskConicalIcon size={12} color={t.ink3} strokeWidth={2.2} />
          <T variant="meta" className="flex-1 text-[12.5px] leading-[17px]">
            Demo clock: {longDate(now, tz)}, {localClock(now, tz)}, so the demo day is “
            {dayPhrase(graph.events[0]!.start, now, tz)}”.
          </T>
        </View>
      ) : null}

      {!graph ? (
        <Surface className="mt-6 gap-3 p-4">
          <View className="gap-1">
            <T variant="cardTitle">Nothing to ask about yet</T>
            <T className="text-[15px] leading-[22px]">
              Load the demo day, or connect your photos in Sources, and LifeCache rebuilds your days
              on this phone. Then ask things like “What did I do yesterday?”
            </T>
          </View>
          <PillButton label="Load demo day" loading={demo.loading} onPress={demo.load} />
        </Surface>
      ) : null}

      {offered.length ? (
        <Animated.View entering={FadeInDown.springify().damping(18)} className="mt-7 gap-2.5">
          <T variant="caption" className="ml-1 uppercase">
            Try asking
          </T>
          <View className="flex-row flex-wrap gap-2">
            {offered.map((q) => (
              <Suggestion key={q} text={q} onPress={() => askAbout(q)} />
            ))}
          </View>
        </Animated.View>
      ) : null}

      <View className="mt-7 gap-2.5">
        <View className="ml-1 flex-row items-center gap-1.5">
          <ClockIcon size={12} color={t.ink3} strokeWidth={2.4} />
          <T variant="caption" className="uppercase">
            Recent
          </T>
        </View>
        {recent.items.length ? (
          recent.items.map((item) => (
            <RecentCard key={item.question} item={item} onPress={() => askAbout(item.question)} />
          ))
        ) : (
          <T variant="meta" className="ml-1 text-[14px]">
            Questions you ask show up here, so you can open them again.
          </T>
        )}
      </View>
    </Screen>
  );
}
