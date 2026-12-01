import { BackButton } from '@/components/nav/back-button';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { BENCHMARK, METHODS, type Comparison, type Method } from '@/lib/benchmark';
import { useTokens } from '@/lib/use-tokens';
import * as React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const percent = (x: number) => `${Math.round(x * 100)}%`;

function useMethodColours(): Record<Method, string> {
  const t = useTokens();
  return { LifeCache: t.accent, 'Stay-point': 'rgba(255,255,255,0.38)', Calendar: 'rgba(255,255,255,0.18)' };
}

/** A horizontal bar that grows to `value` (0–1) when the screen opens. */
function Bar({ value, colour, delay = 0, height = 8 }: { value: number; colour: string; delay?: number; height?: number }) {
  const grown = useSharedValue(0);
  React.useEffect(() => {
    grown.value = withDelay(delay, withTiming(value, { duration: 700 }));
  }, [grown, value, delay]);
  const style = useAnimatedStyle(() => ({ width: `${grown.value * 100}%` }));
  return (
    <View className="flex-1 overflow-hidden rounded-full bg-white/[0.05]" style={{ height }}>
      <Animated.View style={[{ height, borderRadius: 999, backgroundColor: colour }, style]} />
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <T variant="caption" className="ml-1 mt-8 uppercase">
      {children}
    </T>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const t = useTokens();
  return (
    <Surface className="flex-1 gap-1 p-3.5">
      <T className="font-inter-bold text-[26px] leading-8" style={{ color: t.ok }}>
        {value}
      </T>
      <T variant="meta" className="text-[12.5px] leading-[17px]">
        {label}
      </T>
    </Surface>
  );
}

function Legend() {
  const colours = useMethodColours();
  return (
    <View className="flex-row flex-wrap gap-x-4 gap-y-1 border-b border-white/[0.05] pb-3">
      {METHODS.map((m) => (
        <View key={m} className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colours[m] }} />
          <T variant="meta" className="text-[12.5px]">
            {m}
          </T>
        </View>
      ))}
    </View>
  );
}

function ComparisonChart({ item, index }: { item: Comparison; index: number }) {
  const colours = useMethodColours();
  return (
    <View className={`gap-2 py-3.5 ${index ? 'border-t border-white/[0.05]' : ''}`}>
      <View>
        <T className="font-inter-semibold text-[15px] text-foreground">{item.label}</T>
        <T variant="meta" className="text-[12.5px] leading-[17px]">
          {item.detail}
        </T>
      </View>
      {METHODS.map((m, i) => (
        <View key={m} className="flex-row items-center gap-3" accessibilityLabel={`${m}: ${percent(item.scores[m])}`}>
          <Bar value={item.scores[m]} colour={colours[m]} delay={index * 80 + i * 60} />
          <T
            className={`w-11 text-right text-[13px] ${m === 'LifeCache' ? 'font-inter-semibold text-foreground' : 'font-inter-medium text-foreground/50'}`}>
            {percent(item.scores[m])}
          </T>
        </View>
      ))}
    </View>
  );
}

/** "How accurate is LifeCache?": the benchmark, as charts, with what it does and doesn't show. */
export default function BenchmarkScreen() {
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const colours = useMethodColours();
  const b = BENCHMARK;

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 64, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}>
        <T variant="title">How accurate is LifeCache?</T>
        <T className="mt-2 text-[15px] leading-[22px]">
          Measured on {b.days} simulated days where the truth is known: presentation days, class days and trips, each with
          wrong rooms, late starts, GPS dead zones and a dead phone mixed in.
        </T>

        <View className="mt-6 flex-row gap-2.5">
          <Stat value={percent(b.comparisons[0].scores.LifeCache)} label="event accuracy (F1) over 60 days" />
          <Stat value={percent(b.contradictionsFound)} label="of planted conflicts caught" />
          <Stat value={percent(b.narrationFaithful)} label="of answer sentences backed by evidence" />
        </View>

        <Heading>Against simpler methods</Heading>
        <Surface className="mt-2 px-4 pt-3.5">
          <Legend />
          {b.comparisons.map((item, i) => (
            <ComparisonChart key={item.label} item={item} index={i} />
          ))}
        </Surface>
        <T variant="meta" className="ml-1 mt-2 text-[12.5px] leading-[18px]">
          Stay-point is the classic method that marks anywhere you stayed 5 minutes as an event. Calendar takes your
          calendar’s word for what happened.
        </T>

        <Heading>Events found, by kind of day</Heading>
        <Surface className="mt-2 gap-4 p-4">
          {b.byDayType.map((d, i) => (
            <View key={d.label} className="gap-2">
              <View className="flex-row items-baseline justify-between">
                <T className="font-inter-semibold text-[15px] text-foreground">{d.label}</T>
                <T variant="meta" className="text-[13px]">
                  <T className="font-inter-semibold text-[13px] text-foreground">{percent(d.lifecache)}</T> vs{' '}
                  {percent(d.stayPoint)}
                </T>
              </View>
              <Bar value={d.lifecache} colour={colours.LifeCache} delay={i * 80} />
              <Bar value={d.stayPoint} colour={colours['Stay-point']} delay={i * 80 + 60} height={5} />
            </View>
          ))}
          <T variant="meta" className="text-[12.5px] leading-[18px]">
            Trips are hardest: the phone dies on the way home, and LifeCache says nothing was recorded rather than guess
            the journey.
          </T>
        </Surface>

        <Heading>Are its confidence scores honest?</Heading>
        <Surface className="mt-2 gap-3 p-4">
          <T className="text-[14px] leading-[21px]">
            When LifeCache says it is 80% sure, it should be right about 80% of the time. The Brier score measures
            this: lower is better.
          </T>
          {[
            { label: 'LifeCache', value: b.brier, colour: t.ok },
            { label: 'Always guessing the average', value: b.brierConstantGuess, colour: 'rgba(255,255,255,0.25)' },
          ].map((row, i) => (
            <View key={row.label} className="gap-1.5">
              <View className="flex-row justify-between">
                <T variant="meta" className="text-[13px]">
                  {row.label}
                </T>
                <T className="font-inter-semibold text-[13px] text-foreground">{row.value.toFixed(3)}</T>
              </View>
              <Bar value={row.value / b.brierConstantGuess} colour={row.colour} delay={i * 80} />
            </View>
          ))}
          <T variant="meta" className="text-[12.5px] leading-[18px]">
            Tested on {b.heldOutDays} days the scores were never tuned on.
          </T>
        </Surface>

        <Heading>What only LifeCache tries</Heading>
        <Surface className="mt-2 px-4">
          {[
            ['Conflicts it flagged that were real', percent(b.contradictionPrecision)],
            ['Location gaps filled at the right place', `${b.gapsBridged[0]} of ${b.gapsBridged[1]}`],
            ['Stayed honest while the phone was off', `${b.honestWhilePhoneOff[0]} of ${b.honestWhilePhoneOff[1]}`],
            [`Place and time claims correct (${b.claimsScored.toLocaleString()})`, percent(b.claimAccuracy)],
            [`Answer sentences that cite their evidence (${b.narrationSentences.toLocaleString()})`, percent(b.narrationFaithful)],
          ].map(([label, value], i) => (
            <View
              key={label}
              className={`flex-row items-center justify-between gap-3 py-3 ${i ? 'border-t border-white/[0.05]' : ''}`}>
              <T variant="meta" className="flex-1 text-[14px]">
                {label}
              </T>
              <T className="font-inter-semibold text-[14px] text-foreground">{value}</T>
            </View>
          ))}
        </Surface>

        <Heading>What this doesn’t show</Heading>
        <T className="ml-1 mt-2 text-[14px] leading-[21px] text-foreground/70">
          These are simulated days. Screenshot text and voice notes are read perfectly and your places are already
          named, so accuracy on a real phone will be lower. It will be measured on real days separately.
        </T>
      </ScrollView>
      <BackButton />
    </View>
  );
}
