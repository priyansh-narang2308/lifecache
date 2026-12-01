import { T } from '@/components/typography';
import type { MapPoint, Tone } from '@/lib/conflicts';
import { fitProjection } from '@/lib/projection';
import { useTokens } from '@/lib/use-tokens';
import * as React from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';

const GRID = 22;
/** Room around the drawing for pins (above) and labels (sides, below); never closer than 160 m across. */
const BOX = { pad: { x: 64, top: 40, bottom: 34 }, minSpanM: 160 };
/** Pin outline with its tip at (0, 0). */
const PIN = 'M0 0 C -2 -6 -10 -11 -10 -18 A 10 10 0 1 1 10 -18 C 10 -11 2 -6 0 0 Z';
const PIN_HALF_WIDTH = 10;

type Projected = MapPoint & { x: number; y: number };

/**
 * A small map drawn on the phone from coordinates alone: no map tiles, no network.
 * Named places are pins with labels; readings are dots, optionally with their accuracy circle.
 */
export function MiniMap({
  points,
  link,
  height = 168,
}: {
  points: MapPoint[];
  link?: { from: MapPoint; to: MapPoint; label: string };
  height?: number;
}) {
  const t = useTokens();
  const [width, setWidth] = React.useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const colour = (tone: Tone) => (tone === 'ok' ? t.ok : t.conflict);

  const { projected, scale } = React.useMemo(() => {
    if (!width || points.length === 0) return { projected: [] as Projected[], scale: 1 };
    const { toXY, scale } = fitProjection(points, { ...BOX, width, height });
    return { projected: points.map((p): Projected => ({ ...p, ...toXY(p) })), scale };
  }, [points, width, height]);
  const find = (p: MapPoint) => projected[points.indexOf(p)];
  const from = link ? find(link.from) : undefined;
  const to = link ? find(link.to) : undefined;
  const pins = projected.filter((p) => p.label);
  const describe = pins.map((p) => p.label).join(', ');

  return (
    <View className="gap-1.5">
      <View
        onLayout={onLayout}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Map of ${describe}${link ? `, ${link.label} apart` : ''}`}
        style={{
          height,
          borderRadius: 20,
          overflow: 'hidden',
          backgroundColor: t.mapBg,
          borderWidth: 1,
          borderColor: t.surfaceBorder,
        }}>
        {width ? (
          <Svg width={width} height={height}>
            {Array.from({ length: Math.ceil(width / GRID) }, (_, i) => (
              <Line
                key={`v${i}`}
                x1={i * GRID}
                y1={0}
                x2={i * GRID}
                y2={height}
                stroke={t.mapGrid}
                strokeWidth={1}
              />
            ))}
            {Array.from({ length: Math.ceil(height / GRID) }, (_, i) => (
              <Line
                key={`h${i}`}
                x1={0}
                y1={i * GRID}
                x2={width}
                y2={i * GRID}
                stroke={t.mapGrid}
                strokeWidth={1}
              />
            ))}

            {projected.map((p, i) =>
              p.accuracyM ? (
                <Circle
                  key={`acc${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={Math.min(p.accuracyM * scale, height)}
                  fill={colour(p.tone)}
                  fillOpacity={0.1}
                  stroke={colour(p.tone)}
                  strokeOpacity={0.5}
                  strokeDasharray="3 4"
                />
              ) : null
            )}

            {from && to ? (
              <Line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={t.ink}
                strokeOpacity={0.45}
                strokeWidth={2}
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
            ) : null}

            {projected.map((p, i) =>
              p.label ? null : (
                <Circle
                  key={`dot${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={3.5}
                  fill={colour(p.tone)}
                  fillOpacity={0.85}
                  stroke={t.mapBg}
                  strokeWidth={1.5}
                />
              )
            )}

            {pins.map((p, i) => (
              <G key={`pin${i}`} x={p.x} y={p.y}>
                <Path d={PIN} fill={colour(p.tone)} stroke={t.mapBg} strokeWidth={1.5} />
                <Circle cx={0} cy={-18} r={3.6} fill={t.mapBg} />
              </G>
            ))}
          </Svg>
        ) : null}

        {pins.map((p, i) => {
          // Beside the pin's head, on the side facing the middle, so it stays on the map and off the dots.
          const side =
            p.x < width / 2
              ? { left: p.x + PIN_HALF_WIDTH + 3, maxWidth: width - p.x - PIN_HALF_WIDTH - 11 }
              : { right: width - p.x + PIN_HALF_WIDTH + 3, maxWidth: p.x - PIN_HALF_WIDTH - 11 };
          return (
            <View
              key={`label${i}`}
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: p.y - 29,
                paddingHorizontal: 5,
                paddingVertical: 1,
                borderRadius: 6,
                backgroundColor: t.mapBg,
                ...side,
              }}>
              <T
                className="font-inter-semibold text-[11.5px]"
                style={{ color: colour(p.tone) }}
                numberOfLines={1}>
                {p.label}
              </T>
            </View>
          );
        })}

        {from && to && link ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: (from.x + to.x) / 2 - 50,
              top: (from.y + to.y) / 2 - 11,
              width: 100,
              alignItems: 'center',
            }}>
            <View
              style={{
                paddingHorizontal: 8,
                height: 22,
                borderRadius: 11,
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.6)',
              }}>
              <T className="font-inter-semibold text-[11.5px] text-foreground">{link.label}</T>
            </View>
          </View>
        ) : null}
      </View>
      <T variant="caption" className="ml-1 font-inter-medium text-[11px]">
        Drawn on this phone from coordinates · no map service
      </T>
    </View>
  );
}
