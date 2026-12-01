import { T } from '@/components/typography';
import type { DayMap as DayMapData, PlaceVisit } from '@/lib/day-map';
import { formatDistance, shortName } from '@/lib/places';
import { fitProjection, type LatLng } from '@/lib/projection';
import { SOURCES } from '@/lib/sources';
import { useTokens } from '@/lib/use-tokens';
import { haptic } from '@/lib/preferences';
import { useRouter } from 'expo-router';
import { ChevronLeftIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

const HEIGHT = 196;
const GRID = 22;
const BUBBLE_H = 24;
/** Stops closer than this on screen are merged into one cluster you can tap to zoom into. */
const CLUSTER_PX = 36;
const PATH_COLOUR = SOURCES.location.colour;

type XY = { x: number; y: number };
type Cluster = { visits: PlaceVisit[]; at: XY };
type Rect = { left: number; top: number; right: number; bottom: number };

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
/** Rough width of an 11.5 px Inter label, enough to keep labels from colliding. */
const labelWidth = (text: string) => text.length * 6.6 + 10;
const bubbleText = (visit: PlaceVisit) => visit.stops.join(' · ');
const bubbleWidth = (text: string) => Math.max(BUBBLE_H, text.length * 7.2 + 14);

/** Greedy clustering in visit order: each stop joins the first cluster within reach, or starts its own. */
function cluster(visits: PlaceVisit[], toXY: (p: LatLng) => XY): Cluster[] {
  const clusters: Cluster[] = [];
  for (const visit of visits) {
    const at = toXY(visit.place);
    const near = clusters.find((c) => Math.hypot(c.at.x - at.x, c.at.y - at.y) < CLUSTER_PX);
    if (!near) {
      clusters.push({ visits: [visit], at });
      continue;
    }
    near.visits.push(visit);
    const pts = near.visits.map((v) => toXY(v.place));
    near.at = {
      x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
      y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
    };
  }
  return clusters;
}

/**
 * The whole day on a map drawn on the phone: numbered stops in visit order, the
 * recorded GPS path (solid) and journeys inferred across gaps (dashed). Nearby
 * stops merge into a cluster; tap it to zoom in, tap a stop to open that visit.
 */
export function DayMap({ map }: { map: DayMapData }) {
  const t = useTokens();
  const router = useRouter();
  const [width, setWidth] = React.useState(0);
  const [focus, setFocus] = React.useState<string[] | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  const view = React.useMemo(() => {
    if (!width || map.places.length === 0) return null;
    const shown = focus ? map.places.filter((v) => focus.includes(v.place.id)) : map.places;
    // The whole day fits every place and the path; a zoomed view fits just the chosen places.
    const fit: LatLng[] = [
      ...shown.map((v) => v.place),
      ...(focus ? [] : map.path.flatMap((s) => s.points)),
    ];
    const { toXY } = fitProjection(fit, {
      width,
      height: HEIGHT,
      pad: { x: 44, top: 30, bottom: 30 },
      minSpanM: focus ? 250 : 400,
    });
    const segments = map.path.map((s) => ({ kind: s.kind, points: s.points.map((p) => toXY(p)) }));
    const readings = map.readings.map((p) => toXY(p));
    const clusters = cluster(map.places, toXY);

    // Name single stops where the name fits without covering another label or bubble.
    const taken: Rect[] = clusters.map((c) => {
      const w =
        c.visits.length === 1
          ? bubbleWidth(bubbleText(c.visits[0]!))
          : bubbleWidth(`${c.visits.length} places`);
      return {
        left: c.at.x - w / 2,
        right: c.at.x + w / 2,
        top: c.at.y - BUBBLE_H / 2,
        bottom: c.at.y + BUBBLE_H / 2,
      };
    });
    const labels = new Map<Cluster, { rect: Rect; text: string }>();
    clusters.forEach((c, i) => {
      if (c.visits.length !== 1) return;
      const text = shortName(c.visits[0]!.place);
      const w = labelWidth(text);
      const bubble = taken[i]!;
      const left = c.at.x < width / 2 ? bubble.right + 4 : bubble.left - 4 - w;
      const rect = { left, right: left + w, top: c.at.y - 9, bottom: c.at.y + 9 };
      const fits =
        rect.left >= 4 && rect.right <= width - 4 && rect.top >= 4 && rect.bottom <= HEIGHT - 4;
      if (fits && !taken.some((r, j) => j !== i && overlaps(r, rect))) {
        labels.set(c, { rect, text });
        taken.push(rect);
      }
    });
    return { segments, readings, clusters, labels };
  }, [map, width, focus]);

  const zoomTo = (visits: PlaceVisit[]) => {
    haptic.selection();
    setFocus(visits.map((v) => v.place.id));
  };
  const openVisit = (visit: PlaceVisit) =>
    router.push({ pathname: '/event/[id]', params: { id: visit.eventIds[0]! } });
  const placeCount = map.places.length;

  return (
    <View className="gap-2">
      <View
        onLayout={onLayout}
        style={{
          height: HEIGHT,
          borderRadius: 20,
          overflow: 'hidden',
          backgroundColor: t.mapBg,
          borderWidth: 1,
          borderColor: t.surfaceBorder,
        }}>
        {view ? (
          <Animated.View
            key={focus?.join('+') ?? 'day'}
            entering={FadeIn.duration(260)}
            style={{ flex: 1 }}>
            <Svg width={width} height={HEIGHT} accessible={false}>
              {Array.from({ length: Math.ceil(width / GRID) }, (_, i) => (
                <Line
                  key={`v${i}`}
                  x1={i * GRID}
                  y1={0}
                  x2={i * GRID}
                  y2={HEIGHT}
                  stroke={t.mapGrid}
                  strokeWidth={1}
                />
              ))}
              {Array.from({ length: Math.ceil(HEIGHT / GRID) }, (_, i) => (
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
              {view.readings.map((p, i) => (
                <Circle
                  key={`r${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={1.8}
                  fill={PATH_COLOUR}
                  fillOpacity={0.35}
                />
              ))}
              {view.segments.map((s, i) => (
                <Polyline
                  key={`seg${i}`}
                  points={s.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={s.kind === 'recorded' ? PATH_COLOUR : t.accent}
                  strokeOpacity={s.kind === 'recorded' ? 0.75 : 0.9}
                  strokeWidth={s.kind === 'recorded' ? 2.5 : 2}
                  strokeDasharray={s.kind === 'inferred' ? '5 5' : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
            </Svg>

            {view.clusters.map((c) => {
              const single = c.visits.length === 1 ? c.visits[0]! : undefined;
              const text = single ? bubbleText(single) : `${c.visits.length} places`;
              const w = bubbleWidth(text);
              const conflict = c.visits.some((v) => v.conflict);
              const names = c.visits.map((v) => shortName(v.place)).join(', ');
              return (
                <Pressable
                  key={c.visits.map((v) => v.place.id).join('+')}
                  onPress={() => (single ? openVisit(single) : zoomTo(c.visits))}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={
                    single
                      ? `Stop ${single.stops.join(' and ')}: ${single.place.name}${conflict ? ', has a conflict' : ''}`
                      : `${c.visits.length} places close together: ${names}`
                  }
                  accessibilityHint={single ? 'Opens this visit' : 'Zooms in on these places'}
                  className="active:opacity-75"
                  style={{
                    position: 'absolute',
                    left: c.at.x - w / 2,
                    top: c.at.y - BUBBLE_H / 2,
                    width: w,
                    height: BUBBLE_H,
                    borderRadius: BUBBLE_H / 2,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: single ? t.ink : t.accent,
                    borderWidth: 2,
                    borderColor: conflict ? t.conflict : t.mapBg,
                  }}>
                  <T
                    className="font-inter-bold text-[11.5px]"
                    style={{ color: single ? t.background : '#FFFFFF' }}>
                    {text}
                  </T>
                </Pressable>
              );
            })}

            {[...view.labels.values()].map(({ rect, text }) => (
              <View
                key={`label-${text}`}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: rect.left,
                  top: rect.top,
                  height: 18,
                  paddingHorizontal: 5,
                  borderRadius: 6,
                  justifyContent: 'center',
                  backgroundColor: t.mapBg,
                }}>
                <T
                  className="font-inter-semibold text-[11.5px] text-foreground/80"
                  numberOfLines={1}>
                  {text}
                </T>
              </View>
            ))}

            {focus ? (
              <Pressable
                onPress={() => {
                  haptic.selection();
                  setFocus(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="Show the whole day"
                hitSlop={8}
                className="absolute left-2.5 top-2.5 h-7 flex-row items-center gap-1 rounded-full bg-background/90 pl-1.5 pr-3 active:opacity-70">
                <ChevronLeftIcon size={15} color={t.ink} strokeWidth={2.4} />
                <T className="font-inter-semibold text-[12px] text-foreground">Whole day</T>
              </Pressable>
            ) : null}
          </Animated.View>
        ) : null}
      </View>

      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <T variant="meta" className="text-[13px]">
          {placeCount} {placeCount === 1 ? 'place' : 'places'} · {map.stopCount} stops ·{' '}
          {formatDistance(map.travelledM)} between them
        </T>
        <View className="flex-row items-center gap-1.5">
          <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: PATH_COLOUR }} />
          <T variant="meta" className="text-[12px]">
            Recorded
          </T>
          <View className="ml-1.5 flex-row gap-[3px]">
            <View style={{ width: 5, height: 2, borderRadius: 1, backgroundColor: t.accent }} />
            <View style={{ width: 5, height: 2, borderRadius: 1, backgroundColor: t.accent }} />
          </View>
          <T variant="meta" className="text-[12px]">
            Inferred
          </T>
        </View>
      </View>
    </View>
  );
}
