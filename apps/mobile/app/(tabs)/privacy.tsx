import { PillButton } from '@/components/pill-button';
import { Screen } from '@/components/screen';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { cachedGraphs, counts, databaseBytes, recordsBySource, storageInfo } from '@/lib/db';
import { voiceBytes } from '@/lib/ingest';
import { modelAvailable } from '@/lib/narration';
import { networkActivity, onNetworkActivity } from '@/lib/network-watch';
import { useRecent } from '@/lib/recent';
import { countOf } from '@/lib/sources';
import { useCorrections, useDeleteEverything, useSources, useTimeline } from '@/lib/store';
import { localClock } from '@lifecache/engine';
import { useTokens } from '@/lib/use-tokens';
import { ai } from '@/modules/lifecache-ai';
import { ocr } from '@/modules/lifecache-ocr';
import { haptic, usePreferences } from '@/lib/preferences';
import { setAppLock, useUnlockName } from '@/lib/app-lock';
import { useRouter } from 'expo-router';
import {
  ChartColumnIcon,
  ChevronRightIcon,
  CpuIcon,
  LockIcon,
  LockOpenIcon,
  ScanFaceIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  Trash2Icon,
  type LucideIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Alert, Platform, Pressable, Switch, View } from 'react-native';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "1.4 MB", "820 KB", "0 KB". */
function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.round(bytes / 1_000)} KB`;
}

function Row({ label, value, first }: { label: React.ReactNode; value: string; first?: boolean }) {
  return (
    <View
      className={`flex-row items-center justify-between gap-3 py-2.5 ${first ? '' : 'border-t border-white/[0.05]'}`}>
      {typeof label === 'string' ? (
        <T variant="meta" className="flex-1 text-[14px]">
          {label}
        </T>
      ) : (
        label
      )}
      <T className="font-inter-medium text-[14px] text-foreground">{value}</T>
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <T variant="caption" className="ml-1 mt-7 uppercase">
      {children}
    </T>
  );
}

/** A tappable row leading somewhere else, inside a Surface. */
function LinkRow({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-70">
      <View className="h-8 w-8 items-center justify-center rounded-tile bg-accent/15">
        <Icon size={16} color={t.accent} strokeWidth={2.4} />
      </View>
      <T className="flex-1 font-inter-medium text-[15px] text-foreground">{label}</T>
      <ChevronRightIcon size={18} color={t.ink3} />
    </Pressable>
  );
}

/** What left the phone since LifeCache opened, counted request by request. */
function NothingLeft() {
  const t = useTokens();
  const [activity, setActivity] = React.useState(networkActivity);
  React.useEffect(() => {
    const update = () => setActivity(networkActivity());
    const stop = onNetworkActivity(update);
    update(); // anything counted between the first render and subscribing
    return stop;
  }, []);
  const clean = activity.requests === 0;
  const Icon = clean ? ShieldCheckIcon : ShieldAlertIcon;
  const colour = clean ? t.ok : t.conflict;

  return (
    <Surface className="mt-5 gap-3 p-5">
      <View className="flex-row items-center gap-3">
        <View
          className="h-11 w-11 items-center justify-center rounded-tile"
          style={{ backgroundColor: `${colour}26` }}>
          <Icon size={22} color={colour} strokeWidth={2.2} />
        </View>
        <View className="flex-1">
          <T className="font-inter-bold text-[22px] leading-7 text-foreground">
            {clean
              ? '0 bytes left this phone'
              : `${activity.requests} ${activity.requests === 1 ? 'request' : 'requests'} left this phone`}
          </T>
          <T variant="meta" className="text-[13px]">
            Counted since LifeCache opened at{' '}
            {localClock(activity.since, -new Date().getTimezoneOffset())}
          </T>
        </View>
      </View>
      <T className="text-[14px] leading-[21px]">
        {clean
          ? 'Every network request LifeCache’s code makes is counted here. It has made none: your data, and what LifeCache works out from it, stayed on this phone.'
          : `LifeCache’s code contacted ${activity.hosts.join(', ')}. LifeCache itself never sends your data anywhere, so this is shown to you rather than hidden.`}
      </T>
      {activity.devServer ? (
        <T variant="meta" className="text-[12px] leading-[17px]">
          This is a development build: {activity.devServer}{' '}
          {activity.devServer === 1 ? 'connection' : 'connections'} to the development server on
          your computer (code reloads) aren’t counted.
        </T>
      ) : null}
    </Surface>
  );
}

/** What is stored, how big it is, and whether it's encrypted. */
function Stored() {
  const t = useTokens();
  // Read again whenever the stored data, answers or sources change.
  const { graph } = useTimeline();
  const { answers } = useCorrections();
  const { sources } = useSources();
  const info = React.useMemo(() => storageInfo(), []);
  const stats = React.useMemo(
    () => ({
      totals: counts(),
      bySource: recordsBySource(),
      bytes: databaseBytes(),
      voice: voiceBytes(),
      graphs: cachedGraphs(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [graph, answers, sources]
  );
  const Lock = info.encrypted ? LockIcon : LockOpenIcon;

  return (
    <Surface className="mt-2 gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <View
          className={`h-9 w-9 items-center justify-center rounded-tile ${info.encrypted ? 'bg-ok/15' : 'bg-conflict/15'}`}>
          <Lock size={17} color={info.encrypted ? t.ok : t.conflict} strokeWidth={2.3} />
        </View>
        <View className="flex-1">
          <T variant="cardTitle">
            {info.encrypted ? 'Encrypted on this phone' : 'Not encrypted in this preview'}
          </T>
          <T variant="meta" className="text-[13px] leading-[18px]">
            {info.encrypted
              ? `SQLCipher ${info.cipherVersion} · AES-256 key in the ${Platform.OS === 'ios' ? 'Keychain' : 'Android Keystore'}`
              : 'Expo Go has no SQLCipher. Installed builds encrypt the database with a key in the Keychain / Keystore.'}
          </T>
        </View>
      </View>

      <View className="border-t border-white/[0.06]">
        {stats.bySource.map(({ source, count }, i) => (
          <Row
            key={source}
            first={i === 0}
            label={
              <View className="flex-1 flex-row items-center gap-2.5">
                <SourceTile source={source} size={24} />
                <T variant="meta" className="text-[14px]">
                  {capitalise(countOf(source, count).replace(/^[\d,]+ /, ''))}
                </T>
              </View>
            }
            value={count.toLocaleString()}
          />
        ))}
        <Row
          label="Your answers to conflicts"
          value={String(stats.totals.corrections)}
          first={!stats.bySource.length}
        />
        <Row label="Rebuilt timelines kept" value={String(stats.graphs)} />
        <Row label="Database" value={formatBytes(stats.bytes)} />
        {stats.voice ? (
          <Row label="Voice note recordings" value={formatBytes(stats.voice)} />
        ) : null}
      </View>
    </Surface>
  );
}

type Model = { name: string; detail: string; on: boolean };

/** The on-device AI LifeCache uses here, and whether each is running on this phone. */
function useModels(): Model[] {
  return React.useMemo(() => {
    const ios = Platform.OS === 'ios';
    const story = ai?.storyAvailability?.();
    const noBuild = 'Needs the installed app (not Expo Go)';
    return [
      {
        name: 'Text in screenshots',
        detail: ocr ? (ios ? 'Apple Vision' : 'ML Kit, bundled in the app') : noBuild,
        on: Boolean(ocr),
      },
      {
        name: 'Voice note transcripts',
        detail: ai
          ? ios
            ? 'Apple speech recognition, on-device only'
            : 'Android’s on-device recogniser (Android 13+)'
          : noBuild,
        on: Boolean(ai),
      },
      {
        name: 'Ask in other words',
        detail: ai?.related
          ? 'Built-in word groups + Apple word embeddings'
          : 'Built-in word groups',
        on: true,
      },
      {
        name: 'Answers written by a model',
        detail: modelAvailable()
          ? 'Apple Intelligence, checked sentence by sentence'
          : (story?.reason ?? (ai ? 'iPhone with Apple Intelligence only' : noBuild)),
        on: modelAvailable(),
      },
    ];
  }, []);
}

function Models() {
  const t = useTokens();
  const models = useModels();
  return (
    <Surface className="mt-2 overflow-hidden px-4">
      {models.map((m, i) => (
        <View
          key={m.name}
          className={`flex-row items-center gap-3 py-3 ${i ? 'border-t border-white/[0.05]' : ''}`}>
          <View className="h-8 w-8 items-center justify-center rounded-tile bg-white/[0.06]">
            <CpuIcon size={15} color={m.on ? t.ok : t.ink3} strokeWidth={2.2} />
          </View>
          <View className="flex-1 gap-0.5">
            <T className="font-inter-medium text-[15px] text-foreground">{m.name}</T>
            <T variant="meta" className="text-[13px] leading-[18px]">
              {m.detail}
            </T>
          </View>
          <T className="font-inter-semibold text-[13px]" style={{ color: m.on ? t.ok : t.ink3 }}>
            {m.on ? 'On' : 'Off'}
          </T>
        </View>
      ))}
    </Surface>
  );
}

/** Delete every record, answer, recording and log, after saying exactly what goes. */
/** Face ID / fingerprint before LifeCache opens. Off by default; turning it on needs an unlock. */
function AppLock() {
  const t = useTokens();
  const { appLock } = usePreferences();
  const name = useUnlockName();
  const toggle = () => setAppLock(!appLock);
  return (
    <Surface className="mt-3 overflow-hidden">
      <Pressable
        onPress={toggle}
        accessibilityRole="switch"
        accessibilityState={{ checked: appLock }}
        accessibilityLabel={`Lock with ${name}`}
        className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-70">
        <View className="h-8 w-8 items-center justify-center rounded-tile bg-accent/15">
          <ScanFaceIcon size={16} color={t.accent} strokeWidth={2.4} />
        </View>
        <View className="flex-1 gap-0.5">
          <T className="font-inter-medium text-[15px] text-foreground">Lock with {name}</T>
          <T variant="meta" className="text-[13px] leading-[18px]">
            Ask before LifeCache opens, and after 30 seconds away
          </T>
        </View>
        <Switch
          value={appLock}
          onValueChange={toggle}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          trackColor={{ true: t.accent, false: 'rgba(255,255,255,0.14)' }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="rgba(255,255,255,0.14)"
        />
      </Pressable>
    </Surface>
  );
}

function DeleteEverything() {
  const deleteAll = useDeleteEverything();
  const recent = useRecent();
  const [deleting, setDeleting] = React.useState(false);

  const confirm = () => {
    const n = counts();
    Alert.alert(
      'Delete everything?',
      `${n.observations.toLocaleString()} records, ${n.corrections} answers, your places, recordings and questions are deleted from this phone, and connected sources stop being read. Your photos, calendar and files themselves are not touched. This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAll();
              recent.clearAll();
              haptic.success();
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View className="mt-2 gap-2">
      <PillButton
        label="Delete everything"
        kind="ghost"
        icon={Trash2Icon}
        loading={deleting}
        onPress={confirm}
      />
      <T variant="meta" className="ml-1 text-[12.5px] leading-[18px]">
        Removes everything LifeCache stored on this phone. Your own photos, calendar, chats and
        files are never changed.
      </T>
    </View>
  );
}

export default function PrivacyScreen() {
  const router = useRouter();
  return (
    <Screen>
      <T variant="title" className="mt-2">
        Privacy
      </T>
      <T className="mt-2 text-[15px] leading-[22px]">
        LifeCache reads and works on this phone only. Here is the proof, and the controls.
      </T>

      <NothingLeft />

      <Heading>Stored on this phone</Heading>
      <Stored />

      <Heading>On-device AI</Heading>
      <Models />
      <T variant="meta" className="ml-1 mt-2 text-[12.5px] leading-[18px]">
        All of it runs on this phone with models already on it: nothing is downloaded, and nothing
        is sent for processing.
      </T>
      <Surface className="mt-3 overflow-hidden">
        <LinkRow
          icon={ChartColumnIcon}
          label="How accurate is LifeCache?"
          onPress={() => router.push('/benchmark')}
        />
      </Surface>

      <Heading>Your data</Heading>
      <AppLock />
      <DeleteEverything />
    </Screen>
  );
}
