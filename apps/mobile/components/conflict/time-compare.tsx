import { T } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import { localClock } from '@lifecache/engine';
import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

const MINUTE = 60_000;
const DOT = 12;

/** Planned time vs the time the evidence gives, on one short time axis, with the gap between them. */
export function TimeCompare({
  planned,
  actual,
  actualLabel,
  tz,
}: {
  planned: number;
  actual: number;
  actualLabel: string;
  tz: number;
}) {
  const t = useTokens();
  const [width, setWidth] = React.useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  const gap = actual - planned;
  const margin = Math.max(6 * MINUTE, Math.abs(gap) * 0.9);
  const from = Math.min(planned, actual) - margin;
  const to = Math.max(planned, actual) + margin;
  const x = (at: number) => ((at - from) / (to - from)) * width;
  const minutes = Math.round(Math.abs(gap) / MINUTE);
  const marks = [
    { at: planned, label: 'Calendar', colour: t.conflict },
    { at: actual, label: actualLabel, colour: t.ok },
  ];

  return (
    <View
      accessible
      accessibilityLabel={`Calendar says ${localClock(planned, tz)}; ${actualLabel.toLowerCase()} say ${localClock(actual, tz)}, ${minutes} minutes ${gap > 0 ? 'later' : 'earlier'}`}
      className="rounded-[20px] border px-5 pb-4 pt-3 border-white/[0.06]"
      style={{ backgroundColor: t.mapBg }}>
      <View onLayout={onLayout} style={{ height: 92 }}>
        {width ? (
          <>
            {/* Axis, then the stretch between the two times. */}
            <View
              style={{
                position: 'absolute',
                top: 40,
                left: 0,
                right: 0,
                height: 2,
                borderRadius: 1,
                backgroundColor: t.rail,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 39,
                left: x(Math.min(planned, actual)),
                width: Math.abs(x(actual) - x(planned)),
                height: 4,
                borderRadius: 2,
                backgroundColor: t.conflict,
                opacity: 0.45,
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 46,
                left: (x(planned) + x(actual)) / 2 - 40,
                width: 80,
                alignItems: 'center',
              }}>
              <T className="font-inter-semibold text-[11.5px] text-foreground/70">
                {gap > 0 ? '+' : '−'}
                {minutes} min
              </T>
            </View>

            {marks.map((m, i) => {
              const left = x(m.at);
              // Labels grow outward from their dot (earlier time leftward, later time rightward) so they never collide.
              const earlier = i === (planned <= actual ? 0 : 1);
              const anchor = earlier
                ? { right: Math.max(0, width - left - DOT / 2) }
                : { left: Math.max(0, left - DOT / 2) };
              const align = earlier ? 'flex-end' : 'flex-start';
              return (
                <React.Fragment key={m.label}>
                  <View style={{ position: 'absolute', top: 0, ...anchor, alignItems: align }}>
                    <T
                      className="font-inter-semibold text-[11.5px] uppercase tracking-wide"
                      style={{ color: m.colour }}>
                      {m.label}
                    </T>
                  </View>
                  <View
                    style={{
                      position: 'absolute',
                      top: 41 - DOT / 2,
                      left: left - DOT / 2,
                      width: DOT,
                      height: DOT,
                      borderRadius: DOT / 2,
                      backgroundColor: m.colour,
                      borderWidth: 2,
                      borderColor: t.mapBg,
                    }}
                  />
                  <View style={{ position: 'absolute', top: 64, ...anchor, alignItems: align }}>
                    <T className="font-inter-semibold text-[17px] text-foreground">
                      {localClock(m.at, tz)}
                    </T>
                  </View>
                </React.Fragment>
              );
            })}
          </>
        ) : null}
      </View>
    </View>
  );
}
