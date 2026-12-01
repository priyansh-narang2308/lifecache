import { MiniMap } from '@/components/map/mini-map';
import { BackButton } from '@/components/nav/back-button';
import { PillButton } from '@/components/pill-button';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { formatDistance, shortName } from '@/lib/places';
import { SOURCES } from '@/lib/sources';
import { usePlaces } from '@/lib/store';
import { useTokens } from '@/lib/use-tokens';
import { distanceM, localClock, type KnownPlace, type PlaceSuggestion } from '@lifecache/engine';
import { useRouter } from 'expo-router';
import { ChevronRightIcon, MapPinIcon, PlusIcon, SparklesIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const hoursAndMinutes = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;

function SuggestionCard({ suggestion, places, tz, onName }: { suggestion: PlaceSuggestion; places: KnownPlace[]; tz: number; onName: () => void }) {
  const nearest = places.map((p) => ({ p, d: distanceM(suggestion, p) })).sort((a, b) => a.d - b.d)[0];
  const t = useTokens();
  const visits = `${suggestion.visits} ${suggestion.visits === 1 ? 'visit' : 'visits'}`;
  return (
    <Surface kind="inferred" className="gap-3 p-4">
      <View className="flex-row items-center gap-2">
        <SparklesIcon size={15} color={t.accent} strokeWidth={2.2} />
        <T variant="cardTitle" className="flex-1">
          A place you haven't named
        </T>
      </View>
      <MiniMap points={[{ lat: suggestion.lat, lng: suggestion.lng, tone: 'ok', accuracyM: suggestion.radiusM }]} height={120} />
      <T className="text-[15px] leading-[22px]">
        You spent {hoursAndMinutes(suggestion.minutes)} here across {visits}, first at {localClock(suggestion.firstAt, tz)}. Name it
        and your timeline will use the name.
      </T>
      {nearest ? (
        <T variant="meta" className="-mt-1 text-[13px]">
          About {formatDistance(nearest.d)} from {shortName(nearest.p)}
        </T>
      ) : null}
      <PillButton label="Name this place" icon={MapPinIcon} onPress={onName} />
    </Surface>
  );
}

function PlaceRow({ place, visits, first, onPress }: { place: KnownPlace; visits: number; first: boolean; onPress: () => void }) {
  const t = useTokens();
  const [main, ...rest] = place.name.split(',');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${place.name}, ${visits ? `${visits} stays` : 'no stays this day'}`}
      accessibilityHint="Edit this place"
      className={first ? 'flex-row items-center gap-3 px-4 py-3.5 active:opacity-70' : 'flex-row items-center gap-3 border-t px-4 py-3.5 active:opacity-70 border-white/[0.05]'}>
      <View className="h-9 w-9 items-center justify-center rounded-tile bg-src-location/15">
        <MapPinIcon size={17} color={SOURCES.location.colour} strokeWidth={2.2} />
      </View>
      <View className="flex-1 gap-0.5">
        <T className="font-inter-semibold text-[15px] text-foreground" numberOfLines={1}>
          {main}
        </T>
        <T variant="meta" className="text-[13px]" numberOfLines={1}>
          {[rest.join(',').trim(), `${place.radiusM} m`, visits ? `${visits} ${visits === 1 ? 'stay' : 'stays'}` : null].filter(Boolean).join(' · ')}
        </T>
      </View>
      <ChevronRightIcon size={16} color={t.ink3} />
    </Pressable>
  );
}

/** Your named places and the ones LifeCache noticed you spend time at. */
export default function PlacesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { loaded, places, suggestions, visits, utcOffsetMinutes } = usePlaces();
  const sorted = [...places].sort((a, b) => (visits.get(b.id) ?? 0) - (visits.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const edit = (params: Record<string, string>) => router.push({ pathname: '/places/edit', params });

  return (
    <View className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 64, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <T variant="title">Places</T>
        <T className="mt-1.5 text-[15px] leading-[22px]">
          LifeCache places you on a map of the spots you name. Names stay on this phone.
        </T>

        {!loaded ? (
          <Surface className="mt-6 p-4">
            <T className="text-[15px] leading-[22px]">Load the demo day from Sources first; its places appear here.</T>
          </Surface>
        ) : null}

        {suggestions.length ? (
          <View className="mt-7 gap-2.5">
            <T variant="caption" className="ml-1 uppercase">
              Suggested
            </T>
            {suggestions.map((s) => (
              <SuggestionCard key={`${s.lat},${s.lng}`} suggestion={s} places={places} tz={utcOffsetMinutes} onName={() => edit({ lat: String(s.lat), lng: String(s.lng), radius: String(s.radiusM) })} />
            ))}
          </View>
        ) : null}

        {loaded ? (
          <View className="mt-7 gap-2">
            <View className="flex-row items-center justify-between">
              <T variant="caption" className="ml-1 uppercase">
                Your places · {places.length}
              </T>
            </View>
            {sorted.length ? (
              <Surface className="overflow-hidden">
                {sorted.map((place, i) => (
                  <PlaceRow key={place.id} place={place} visits={visits.get(place.id) ?? 0} first={i === 0} onPress={() => edit({ id: place.id })} />
                ))}
              </Surface>
            ) : null}
            <PillButton label="Add a place" kind="ghost" icon={PlusIcon} onPress={() => edit({})} className="mt-2" />
          </View>
        ) : null}
      </ScrollView>
      <BackButton />
    </View>
  );
}
