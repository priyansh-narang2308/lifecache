import { Chip } from '@/components/chip';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { claimText } from '@/lib/claim-text';
import { CONFLICT_LABEL } from '@/lib/conflicts';
import { mediaOf } from '@/lib/media';
import type { Moment } from '@/lib/moments';
import { useTokens } from '@/lib/use-tokens';
import { localClock, type Observation } from '@lifecache/engine';
import { CheckIcon, PencilIcon, ShuffleIcon, SparklesIcon } from 'lucide-react-native';
import * as React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

const styles = StyleSheet.create({ thumb: { width: 48, height: 48, borderRadius: 10 } });

/** The numbered dot on the rail: dark for evidence, violet for inferred, amber for a conflict. */
export function MomentNumber({ number, moment }: { number: number; moment: Moment }) {
  const t = useTokens();
  const colour =
    moment.kind === 'conflict' ? t.conflict : moment.tone === 'inferred' ? t.accent : t.ink;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: -38,
        top: 14,
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colour,
        borderWidth: 2,
        borderColor: t.background,
      }}>
      <T
        className="font-inter-bold text-[10.5px]"
        style={{
          color: moment.kind === 'claim' && moment.tone === 'evidence' ? t.background : '#FFFFFF',
        }}>
        {number}
      </T>
    </View>
  );
}

/**
 * One moment of the answer: "09:58 · Arrived at Seminar Hall B · Inferred". Its card
 * shape says how it's known; tapping opens the record, the reasoning or the conflict.
 */
export function MomentCard({
  moment,
  number,
  tz,
  photo,
  highlighted,
  onPress,
}: {
  moment: Moment;
  number: number;
  tz: number;
  /** The photo record, for a thumbnail. */
  photo?: Observation;
  highlighted: boolean;
  onPress: () => void;
}) {
  const t = useTokens();
  const time = localClock(moment.at, tz);
  const media = mediaOf(photo);

  const kind =
    moment.kind === 'conflict' ? 'conflict' : moment.tone === 'inferred' ? 'inferred' : 'evidence';
  const label =
    moment.kind === 'conflict'
      ? CONFLICT_LABEL[moment.conflict.type]
      : moment.tone === 'inferred'
        ? 'Inferred'
        : 'Evidence';
  const text = moment.kind === 'conflict' ? moment.title : claimText(moment.claim, moment.source);
  const detail = moment.kind === 'conflict' ? moment.detail : undefined;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${number}. ${time}, ${text}${detail ? `. ${detail}` : ''}. ${label}`}
      accessibilityHint={
        moment.kind === 'conflict'
          ? 'Opens both sides of the conflict'
          : moment.tone === 'inferred'
            ? 'Shows why LifeCache believes this'
            : 'Opens the original record'
      }
      className="active:opacity-80">
      <Surface kind={kind} className={highlighted ? 'border-2 border-accent p-3.5' : 'p-3.5'}>
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-1.5">
            <View className="flex-row items-center gap-2">
              <T variant="meta" className="text-[13px]">
                {time}
              </T>
              {moment.kind === 'conflict' ? (
                <>
                  <Chip kind="conflict" label={label} icon={ShuffleIcon} />
                  {moment.conflict.resolution ? (
                    moment.conflict.resolution.verdict === 'confirmed' ? (
                      <Chip kind="ok" label="You confirmed" icon={CheckIcon} />
                    ) : (
                      <Chip kind="inferred" label="You corrected" icon={PencilIcon} />
                    )
                  ) : null}
                </>
              ) : moment.tone === 'inferred' ? (
                <Chip kind="inferred" label={label} icon={SparklesIcon} />
              ) : (
                <Chip kind="evidence" label={label} />
              )}
            </View>
            <T
              className={
                kind === 'inferred'
                  ? 'text-[15px] leading-[21px] text-foreground/85'
                  : 'text-[15px] leading-[21px] text-foreground'
              }
              numberOfLines={3}>
              {text}
            </T>
            {detail ? (
              <T variant="meta" className="text-[13px] leading-[18px]">
                {detail}
              </T>
            ) : null}
          </View>
          {media ? (
            <Image
              source={media}
              resizeMode="cover"
              style={styles.thumb}
              accessibilityIgnoresInvertColors
            />
          ) : moment.kind === 'claim' && moment.source ? (
            <SourceTile source={moment.source} size={30} />
          ) : null}
        </View>
      </Surface>
      {highlighted ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: 24,
            backgroundColor: t.accent,
            opacity: 0.06,
          }}
        />
      ) : null}
    </Pressable>
  );
}
