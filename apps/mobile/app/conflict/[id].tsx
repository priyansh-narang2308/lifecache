import { MissingItem } from '@/components/state-view';
import { Chip } from '@/components/chip';
import { TimeCompare } from '@/components/conflict/time-compare';
import { EvidenceRows } from '@/components/evidence/evidence-rows';
import { MiniMap } from '@/components/map/mini-map';
import { PillButton } from '@/components/pill-button';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { buildConflictView, type ConflictSide, type ConflictView } from '@/lib/conflicts';
import { useCorrections, useTimeline } from '@/lib/store';
import { recordText } from '@/lib/evidence';
import { mediaOf } from '@/lib/media';
import { useTokens } from '@/lib/use-tokens';
import { localClock, type Observation } from '@lifecache/engine';
import { haptic } from '@/lib/preferences';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArchiveIcon,
  CheckIcon,
  ChevronRightIcon,
  PencilIcon,
  ShuffleIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const GUTTER = 20;

const styles = StyleSheet.create({
  thumb: { width: 72, height: 54, borderRadius: 10 },
});

/** One side of the disagreement. The side LifeCache went with is green; the other is amber, and kept. */
function SideCard({ side, favoured }: { side: ConflictSide; favoured: boolean }) {
  const t = useTokens();
  const colour = favoured ? t.ok : t.conflict;
  const Icon = favoured ? CheckIcon : ArchiveIcon;
  return (
    <View
      className={
        favoured
          ? 'flex-1 gap-1.5 rounded-[18px] border border-ok/40 bg-ok/[0.08] p-3.5'
          : 'flex-1 gap-1.5 rounded-[18px] border border-conflict/40 bg-conflict/[0.07] p-3.5'
      }
      accessible
      accessibilityLabel={`${side.label}: ${side.value}. ${side.lines.join(', ')}. ${favoured ? 'Used' : 'Kept, not used'}.`}>
      <T
        className="font-inter-semibold text-[11.5px] uppercase tracking-wide"
        style={{ color: colour }}>
        {side.label}
      </T>
      <T variant="cardTitle">{side.value}</T>
      <View className="gap-0.5">
        {side.lines.map((line) => (
          <T key={line} variant="meta" className="text-[13px] leading-[18px]">
            {line}
          </T>
        ))}
      </View>
      <View className="mt-auto flex-row items-center gap-1 pt-1.5">
        <Icon size={12} color={colour} strokeWidth={2.6} />
        <T className="font-inter-semibold text-[12px]" style={{ color: colour }}>
          {favoured ? 'Used' : 'Kept, not used'}
        </T>
      </View>
    </View>
  );
}

/** The record a provenance conflict is about, small, opening the full record. */
function RecordPreview({ o, tz }: { o: Observation; tz: number }) {
  const t = useTokens();
  const router = useRouter();
  const media = mediaOf(o);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/evidence/[id]', params: { id: o.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${recordText(o)}, arrived ${localClock(o.time.at, tz)}`}
      accessibilityHint="Opens the photo"
      className="active:opacity-70">
      <Surface className="flex-row items-center gap-3 p-3">
        {media ? (
          <Image source={media} resizeMode="cover" style={styles.thumb} />
        ) : (
          <SourceTile source={o.source} size={54} />
        )}
        <View className="flex-1 gap-0.5">
          <T className="font-inter-semibold text-[15px] text-foreground" numberOfLines={1}>
            {String(o.meta.fileName ?? recordText(o))}
          </T>
          <T variant="meta" className="text-[13px]">
            {recordText(o)} · arrived {localClock(o.time.at, tz)}
          </T>
        </View>
        <ChevronRightIcon size={16} color={t.ink3} />
      </Surface>
    </Pressable>
  );
}

function Visual({ view, all, tz }: { view: ConflictView; all: Observation[]; tz: number }) {
  const v = view.visual;
  if (!v) return null;
  if (v.kind === 'map') return <MiniMap points={v.points} link={v.link} />;
  if (v.kind === 'time')
    return (
      <TimeCompare planned={v.planned} actual={v.actual} actualLabel={v.actualLabel} tz={tz} />
    );
  const record = all.find((o) => o.id === v.id);
  return record ? <RecordPreview o={record} tz={tz} /> : null;
}

/** "Looks right" / the correction, or the saved answer with a way to change it. */
function AnswerArea({ view }: { view: ConflictView }) {
  const t = useTokens();
  const corrections = useCorrections();
  const answer = corrections.answers[view.key];

  const choose = (verdict: 'confirmed' | 'corrected') => {
    corrections.answer(view.key, verdict);
    haptic.success();
  };

  if (!answer) {
    return (
      <View className="mt-5 gap-2.5">
        <PillButton label="Looks right" icon={CheckIcon} onPress={() => choose('confirmed')} />
        <PillButton
          label={view.correction}
          kind="ghost"
          icon={PencilIcon}
          onPress={() => choose('corrected')}
        />
      </View>
    );
  }

  const confirmed = answer.verdict === 'confirmed';
  return (
    <View
      className={
        confirmed
          ? 'mt-5 gap-1 rounded-[18px] border border-ok/40 bg-ok/[0.08] p-4'
          : 'mt-5 gap-1 rounded-[18px] border border-accent/40 bg-accent/[0.08] p-4'
      }
      accessibilityLiveRegion="polite">
      <View className="flex-row items-center gap-2">
        {confirmed ? (
          <CheckIcon size={16} color={t.ok} strokeWidth={2.6} />
        ) : (
          <PencilIcon size={15} color={t.accent} strokeWidth={2.4} />
        )}
        <T className="font-inter-semibold text-[15px] text-foreground">
          {confirmed ? 'You confirmed this' : `You said: ${view.correction}`}
        </T>
      </View>
      <T variant="meta" className="text-[13px] leading-[18px]">
        {confirmed
          ? 'Saved on this phone.'
          : 'Saved on this phone. The timeline and the story now follow your answer; the records stay as they were.'}
      </T>
      <Pressable
        onPress={() => corrections.forget(view.key)}
        accessibilityRole="button"
        hitSlop={10}
        className="mt-1.5 self-start active:opacity-60">
        <T
          className="font-inter-semibold text-[14px]"
          style={{ color: confirmed ? t.ok : t.accent }}>
          Change answer
        </T>
      </Pressable>
    </View>
  );
}

/** Sheet: where the data disagrees, both sides, which one LifeCache used and why, and the user's say. */
export default function ConflictSheet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const { graph, config } = useTimeline();
  const conflict = graph?.contradictions.find((c) => c.id === id);
  const view = React.useMemo(
    () => (conflict && graph && config ? buildConflictView(conflict, graph, config) : null),
    [conflict, graph, config]
  );

  if (!graph || !config || !view) {
    return <MissingItem what="conflict" />;
  }
  const tz = config.utcOffsetMinutes;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: GUTTER,
        paddingTop: 28,
        paddingBottom: insets.bottom + 28,
      }}>
      <Chip kind="conflict" label={view.typeLabel} icon={ShuffleIcon} />
      <T variant="title" className="mt-3 text-[24px] leading-[30px]">
        {view.question}
      </T>

      <View className="mt-4">
        <Visual view={view} all={graph.observations} tz={tz} />
      </View>

      <View className="mt-3 flex-row gap-2.5">
        <SideCard side={view.disputed} favoured={false} />
        <SideCard side={view.favoured} favoured />
      </View>

      <View className="mt-5 gap-1.5">
        <T variant="caption" className="uppercase">
          Why
        </T>
        <T className="text-[15px] leading-[22px]">{view.reason}</T>
      </View>

      <AnswerArea view={view} />

      <T variant="caption" className="mt-8 uppercase">
        The evidence
      </T>
      <Surface className="mt-2 px-4 py-2">
        <View className="flex-row items-center gap-2 pb-0.5 pt-2.5">
          <View className="h-2 w-2 rounded-full" style={{ backgroundColor: t.ok }} />
          <T className="font-inter-semibold text-[13px] text-foreground/80">
            For "{view.favoured.value}"
          </T>
        </View>
        <EvidenceRows items={view.favoured.items} tz={tz} />
        {view.disputed.items.length ? (
          <>
            <View className="my-1.5 h-px bg-foreground/[0.08]" />
            <View className="flex-row items-center gap-2 pb-0.5 pt-2.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: t.conflict }} />
              <T className="font-inter-semibold text-[13px] text-foreground/80">
                For "{view.disputed.value}"
              </T>
            </View>
            <EvidenceRows items={view.disputed.items} tz={tz} />
          </>
        ) : null}
      </Surface>
    </ScrollView>
  );
}
