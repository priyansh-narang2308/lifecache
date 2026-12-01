import { MissingItem } from '@/components/state-view';
import { Chip } from '@/components/chip';
import { ConfidenceGauge } from '@/components/confidence-gauge';
import { EvidenceRows } from '@/components/evidence/evidence-rows';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { BENCHMARK } from '@/lib/benchmark';
import { claimText } from '@/lib/claim-text';
import { useTimeline } from '@/lib/store';
import { RULE_EXPLAINED, ruleLabel } from '@/lib/rules';
import { useTokens } from '@/lib/use-tokens';
import {
  CALIBRATION,
  localClock,
  uncalibrate,
  type Claim,
  type Observation,
} from '@lifecache/engine';
import { useLocalSearchParams } from 'expo-router';
import { FileStackIcon, GaugeIcon, SparklesIcon } from 'lucide-react-native';
import * as React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GUTTER = 20;
const pct = (p: number) => `${Math.round(p * 100)}%`;

/** How the score was made comparable: Platt-calibrated per rule, or straight from source reliability. */
function CalibrationNote({ claim }: { claim: Claim }) {
  const t = useTokens();
  const fitted = CALIBRATION.rules[claim.rule];

  if (!fitted) {
    return (
      <T className="text-[15px] leading-[22px]">
        This score comes straight from how reliable the sources are. It isn't rescaled.
      </T>
    );
  }

  const raw = uncalibrate(claim.rule, claim.confidence);
  return (
    <View className="gap-3">
      <View
        className="flex-row items-center gap-2.5"
        accessible
        accessibilityLabel={`Raw score ${pct(raw)}, calibrated to ${pct(claim.confidence)}`}>
        <View className="rounded-full px-3 py-1 bg-white/[0.08]">
          <T className="font-inter-semibold text-[13px] text-foreground/70">Raw {pct(raw)}</T>
        </View>
        <T className="text-[15px]" style={{ color: t.ink3 }}>
          →
        </T>
        <View className="rounded-full bg-accent/15 px-3 py-1">
          <T className="font-inter-semibold text-[13px] text-accent">
            Calibrated {pct(claim.confidence)}
          </T>
        </View>
      </View>
      <T className="text-[15px] leading-[22px]">
        Scores from this rule are rescaled using {fitted.n} claims from{' '}
        {CALIBRATION.fittedOn.length} practice days, so that a claim shown at 80% turns out right
        about 8 times in 10.
      </T>
      <T variant="meta" className="text-[13px] leading-[18px]">
        Checked on {BENCHMARK.heldOutDays} different days: place, arrival and departure scores have
        a Brier score of {BENCHMARK.brier.toFixed(3)} (lower is better; always guessing the average
        scores {BENCHMARK.brierConstantGuess.toFixed(3)}). Synthetic benchmark days.
      </T>
    </View>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mt-6 gap-2">
      <T variant="caption" className="ml-1 uppercase">
        {title}
      </T>
      {children}
    </View>
  );
}

/** Sheet: why LifeCache believes one claim — the rule, the records, the score and how it was calibrated. */
export default function WhySheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const { graph, config } = useTimeline();
  const claim = graph?.claims.find((c) => c.id === id);

  if (!graph || !config || !claim) {
    return <MissingItem what="claim" />;
  }

  const tz = config.utcOffsetMinutes;
  const byId = new Map(graph.observations.map((o) => [o.id, o]));
  const get = (ids: string[]) =>
    ids.map((x) => byId.get(x)).filter((o): o is Observation => Boolean(o));
  const support = get(claim.evidenceIds);
  const against = get(claim.counterEvidenceIds);
  const event = graph.events.find((e) => e.id === claim.eventId);
  const inferred = claim.label === 'inference';
  const time =
    claim.end && claim.end - claim.at > 60_000
      ? `${localClock(claim.at, tz)}–${localClock(claim.end, tz)}`
      : localClock(claim.at, tz);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: GUTTER,
        paddingTop: 28,
        paddingBottom: insets.bottom + 28,
      }}>
      <View className="flex-row items-center gap-2">
        {inferred ? (
          <Chip kind="inferred" label="Inferred" icon={SparklesIcon} />
        ) : (
          <Chip kind="evidence" label="Evidence" />
        )}
        <T variant="meta" className="text-[13px]">
          Why?
        </T>
      </View>
      <T variant="title" className="mt-3 text-[22px] leading-[28px]">
        {claimText(claim, support[0]?.source)}
      </T>
      <T variant="meta" className="mt-1.5">
        {time}
        {event ? ` · ${event.title}` : ''}
      </T>

      <Surface className="mt-5 p-4">
        <ConfidenceGauge confidence={claim.confidence} />
      </Surface>

      <Block title="How it was worked out">
        <Surface kind={inferred ? 'inferred' : 'plain'} className="gap-1.5 p-4">
          <View className="flex-row items-center gap-2">
            {inferred ? (
              <SparklesIcon size={15} color={t.accent} strokeWidth={2.2} />
            ) : (
              <FileStackIcon size={15} color={t.ink2} strokeWidth={2.2} />
            )}
            <T variant="cardTitle">{ruleLabel(claim.rule)}</T>
          </View>
          <T className="text-[15px] leading-[22px]">
            {RULE_EXPLAINED[claim.rule] ??
              'Worked out by the reconstruction engine from the records below.'}
          </T>
        </Surface>
      </Block>

      <Block title="Calibration">
        <Surface className="p-4">
          <View className="mb-2 flex-row items-center gap-2">
            <GaugeIcon size={15} color={t.ink2} strokeWidth={2.2} />
            <T className="font-inter-semibold text-[15px] text-foreground">
              {CALIBRATION.rules[claim.rule] ? 'Calibrated on practice days' : 'Not rescaled'}
            </T>
          </View>
          <CalibrationNote claim={claim} />
        </Surface>
      </Block>

      {support.length ? (
        <Block title={inferred ? 'Based on' : 'The record'}>
          <Surface className="px-4 py-1.5">
            <EvidenceRows items={support} tz={tz} />
          </Surface>
        </Block>
      ) : null}

      {against.length ? (
        <Block title="Against it (kept, but outweighed)">
          <Surface kind="conflict" className="px-4 py-1.5">
            <EvidenceRows items={against} tz={tz} />
          </Surface>
        </Block>
      ) : null}
    </ScrollView>
  );
}
