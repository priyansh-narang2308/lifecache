import { Screen } from '@/components/screen';
import { ConnectRow } from '@/components/sources/connect-row';
import { DemoDayCard } from '@/components/sources/demo-day-card';
import { PillButton } from '@/components/pill-button';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { SOURCES } from '@/lib/sources';
import { ADAPTERS, type AdapterId } from '@/lib/ingest';
import { usePlaces, useSources } from '@/lib/store';
import { ago } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { useRouter } from 'expo-router';
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  MapPinIcon,
  RefreshCwIcon,
  SmartphoneIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

const CONNECTABLE = Object.keys(ADAPTERS) as AdapterId[];

/** Opens the places screen: how many are named, and any LifeCache suggests naming. */
function PlacesRow() {
  const router = useRouter();
  const t = useTokens();
  const { loaded, places, suggestions } = usePlaces();
  if (!loaded) return null;
  const detail = `${places.length} named${suggestions.length ? ` · ${suggestions.length} to name` : ''}`;
  return (
    <>
      <T variant="caption" className="ml-1 mt-8 uppercase">
        Places
      </T>
      <Surface className="mt-2 overflow-hidden">
        <Pressable
          onPress={() => router.push('/places')}
          accessibilityRole="button"
          accessibilityLabel={`Your places, ${detail}`}
          className="flex-row items-center gap-3 px-4 py-3 active:opacity-70">
          <View className="h-8 w-8 items-center justify-center rounded-tile bg-src-location/15">
            <MapPinIcon size={16} color={SOURCES.location.colour} strokeWidth={2.2} />
          </View>
          <T className="flex-1 font-inter-medium text-[15px] text-foreground">Your places</T>
          <T
            variant="meta"
            className={suggestions.length ? 'text-[13px] text-accent' : 'text-[13px]'}>
            {detail}
          </T>
          <ChevronRightIcon size={16} color={t.ink3} />
        </Pressable>
      </Surface>
    </>
  );
}

/** How many sources are connected, how much they hold, and a way to check them all now. */
function PhoneSummary({
  connected,
  total,
  records,
}: {
  connected: number;
  total: number;
  records: number;
}) {
  const t = useTokens();
  const phone = useSources();
  return (
    <Surface className="mt-2 gap-4 p-4">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-tile bg-accent/15">
          <SmartphoneIcon size={19} color={t.accent} strokeWidth={2.2} />
        </View>
        <View className="flex-1 gap-0.5">
          <T variant="cardTitle">
            {connected} of {total} sources connected
          </T>
          <T variant="meta" className="text-[13px]">
            {records.toLocaleString()} {records === 1 ? 'record' : 'records'} on this phone ·{' '}
            {phone.checking
              ? 'checking…'
              : phone.checkedAt
                ? `checked ${ago(phone.checkedAt)}`
                : 'not checked yet'}
          </T>
        </View>
      </View>
      <View className="flex-row gap-2.5">
        <PillButton
          label="Check for new"
          kind="ghost"
          icon={RefreshCwIcon}
          loading={phone.checking}
          onPress={phone.checkAll}
          className="h-11 flex-1"
        />
        {records && !phone.shown ? (
          <PillButton
            label="Show timeline"
            kind="ghost"
            icon={CalendarDaysIcon}
            onPress={phone.show}
            className="h-11 flex-1"
          />
        ) : null}
      </View>
    </Surface>
  );
}

/** One group of sources under a heading; nothing when the group is empty. */
function Group({ title, ids }: { title: string; ids: AdapterId[] }) {
  if (!ids.length) return null;
  return (
    <>
      <T variant="caption" className="ml-1 mt-6 uppercase">
        {title}
      </T>
      <Surface className="mt-2 overflow-hidden">
        {ids.map((id, i) => (
          <ConnectRow key={id} id={id} first={i === 0} />
        ))}
      </Surface>
    </>
  );
}

export default function SourcesScreen() {
  const phone = useSources();
  const records = Object.values(phone.sources).reduce((n, s) => n + s.records, 0);

  // Connected first, then what this phone can add, then what it can't (with the reason).
  const connected = CONNECTABLE.filter((id) => phone.sources[id]);
  const unavailable = CONNECTABLE.filter(
    (id) => !phone.sources[id] && ADAPTERS[id].unavailable?.()
  );
  const ready = CONNECTABLE.filter((id) => !connected.includes(id) && !unavailable.includes(id));

  const yourPhone = (
    <>
      <T variant="caption" className="ml-1 mt-8 uppercase">
        Your phone
      </T>
      <PhoneSummary connected={connected.length} total={CONNECTABLE.length} records={records} />
      <Group title="Connected" ids={connected} />
      <Group title="Ready to connect" ids={ready} />
      <Group title="Not on this phone" ids={unavailable} />
      <T variant="meta" className="ml-1 mt-3 text-[13px]">
        Read on this phone only: nothing is uploaded.
      </T>
    </>
  );

  return (
    <Screen>
      <T variant="title" className="mt-2">
        Sources
      </T>
      <T className="mt-1.5 text-[15px] leading-[22px]">
        Where LifeCache's evidence comes from. Everything is read and processed on this phone.
      </T>

      {/* Once the phone's own data is connected, it comes first; the demo day moves below. */}
      {connected.length ? (
        <>
          {yourPhone}
          <PlacesRow />
          <DemoDayCard />
        </>
      ) : (
        <>
          <DemoDayCard />
          <PlacesRow />
          {yourPhone}
        </>
      )}
    </Screen>
  );
}
