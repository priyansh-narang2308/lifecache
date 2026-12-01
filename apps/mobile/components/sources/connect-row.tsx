import { SourceTile } from '@/components/source-tile';
import { T } from '@/components/typography';
import { ADAPTERS, ADAPTER_SOURCES, type AdapterId } from '@/lib/ingest';
import { useSources } from '@/lib/store';
import { ago } from '@/lib/timeline';
import { useTokens } from '@/lib/use-tokens';
import { haptic } from '@/lib/preferences';
import { useRouter } from 'expo-router';
import { ChevronRightIcon } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

/** A thin bar under a source while it indexes: how far, when the source can tell, else a sweep. */
function Progress({ done, total }: { done: number; total?: number }) {
  const t = useTokens();
  // With Reduce Motion on, the bar holds still in the middle instead of sweeping.
  const reduce = useReducedMotion();
  const sweep = useSharedValue(reduce ? 0.5 : 0);
  const known = total !== undefined && total > 0;
  React.useEffect(() => {
    if (!known && !reduce)
      sweep.value = withRepeat(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        -1
      );
  }, [known, reduce, sweep]);
  const moving = useAnimatedStyle(() => ({ left: `${sweep.value * 70}%` }));
  return (
    <View className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/[0.08]">
      {known ? (
        <View
          className="h-full rounded-full"
          style={{ width: `${Math.min(100, (done / total) * 100)}%`, backgroundColor: t.accent }}
        />
      ) : (
        <Animated.View
          className="absolute h-full w-[30%] rounded-full"
          style={[{ backgroundColor: t.accent }, moving]}
        />
      )}
    </View>
  );
}

const succeeded = () =>
  haptic.success();

/**
 * One source LifeCache can read on this phone. A sync source is connected (asking
 * for access), indexes, then can be refreshed or disconnected; an import source
 * takes files the user picks.
 */
export function ConnectRow({ id, first }: { id: AdapterId; first: boolean }) {
  const t = useTokens();
  const router = useRouter();
  const { sources, syncing, errors, access, connect, sync, importFile, disconnect } = useSources();
  const adapter = ADAPTERS[id];
  const state = sources[id];
  const busy = syncing?.id === id;
  const error = errors[id];

  const onConnect = async () => {
    // Access granted in Settings rather than by a prompt: walk the user through it.
    if (adapter.kind === 'sync' && adapter.setup && !(await adapter.hasAccess())) {
      router.push(adapter.setup);
      return;
    }
    if ((await connect(id)) === 'denied') {
      Alert.alert(
        `${adapter.label}: no access`,
        'LifeCache needs access to read it. You can allow it in Settings.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    succeeded();
  };

  // A question from the import (which sender is you?) as an alert with one button per option.
  const ask = (question: string, options: string[]) =>
    new Promise<string | undefined>((resolve) =>
      Alert.alert(question, undefined, [
        ...options.map((option) => ({ text: option, onPress: () => resolve(option) })),
        { text: 'None of these', style: 'cancel' as const, onPress: () => resolve(undefined) },
      ])
    );

  const runImport = async () => {
    try {
      const summary = await importFile(id, ask);
      if (summary === undefined) return;
      succeeded();
      Alert.alert('Imported', summary);
    } catch (e) {
      Alert.alert("Couldn't import that file", e instanceof Error ? e.message : String(e));
    }
  };

  const onImport = () => {
    if (adapter.kind !== 'import') return;
    Alert.alert(adapter.importFile.label, adapter.importFile.howTo, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Choose file', onPress: runImport },
    ]);
  };

  // Sources LifeCache can also create records for (voice notes) offer both ways in.
  const create = adapter.kind === 'import' ? adapter.create : undefined;
  const onAdd = () =>
    create
      ? Alert.alert(adapter.label, undefined, [
          { text: create.label, onPress: () => router.push(create.route) },
          {
            text: adapter.kind === 'import' ? adapter.importFile.label : 'Import',
            onPress: onImport,
          },
          { text: 'Cancel', style: 'cancel' },
        ])
      : onImport();

  const confirmDisconnect = () =>
    Alert.alert(
      `Disconnect ${adapter.label}?`,
      `Its records are deleted from LifeCache and your timeline is rebuilt without them. ${adapter.untouched}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => disconnect(id) },
      ]
    );

  const onManage = () =>
    Alert.alert(adapter.label, `${records} on this phone.`, [
      ...(create ? [{ text: create.label, onPress: () => router.push(create.route) }] : []),
      adapter.kind === 'import'
        ? { text: create ? adapter.importFile.label : 'Import another file', onPress: onImport }
        : { text: 'Check for new ones', onPress: () => sync(id) },
      { text: 'Disconnect', style: 'destructive', onPress: confirmDisconnect },
      { text: 'Cancel', style: 'cancel' },
    ]);

  // Connected, but access was turned off in Settings since.
  const lost = Boolean(state) && adapter.kind === 'sync' && access[id] === false;

  const records = state
    ? `${state.records.toLocaleString()} ${state.records === 1 ? 'record' : 'records'}`
    : '';
  const running = adapter.kind === 'sync' ? adapter.status?.() : undefined;
  const detail = lost
    ? 'Access is off · tap to turn it back on'
    : busy
      ? `Reading… ${syncing.done.toLocaleString()}${syncing.total ? ` of ${syncing.total.toLocaleString()}` : ''}`
      : state
        ? [records, running ?? `updated ${state.syncedAt ? ago(state.syncedAt) : 'never'}`].join(
            ' · '
          )
        : undefined;
  const action = create ? 'Add' : adapter.kind === 'import' ? 'Import' : 'Connect';
  // Can't run on this phone (iPhone, Expo Go): say why instead of offering it.
  const unavailable = state ? undefined : adapter.unavailable?.();
  const onUnavailable = () => unavailable && Alert.alert(adapter.label, unavailable.long);

  return (
    <Pressable
      onPress={
        busy
          ? undefined
          : unavailable
            ? onUnavailable
            : lost
              ? onConnect
              : state
                ? onManage
                : adapter.kind === 'import'
                  ? onAdd
                  : onConnect
      }
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={`${adapter.label}, ${unavailable?.long ?? detail ?? action}`}
      accessibilityHint={
        state
          ? 'Refresh, import or disconnect'
          : adapter.kind === 'import'
            ? 'Pick an export file to read on this phone'
            : 'Asks for access, then reads it on this phone'
      }
      className={`flex-row items-center gap-3 px-4 py-3 active:opacity-70 ${first ? '' : 'border-t border-white/[0.05]'}`}>
      <View className="flex-row gap-1">
        {ADAPTER_SOURCES[id].map((source) => (
          <SourceTile key={source} source={source} />
        ))}
      </View>
      <View className="flex-1 gap-0.5">
        <T className="font-inter-medium text-[15px] text-foreground" numberOfLines={1}>
          {adapter.label}
        </T>
        {detail ? (
          <T
            variant="meta"
            className="text-[13px]"
            numberOfLines={1}
            style={lost ? { color: t.conflict } : undefined}>
            {detail}
          </T>
        ) : null}
        {busy ? <Progress done={syncing.done} total={syncing.total} /> : null}
        {error ? (
          <T className="text-[13px] leading-[18px]" style={{ color: t.conflict }}>
            {error}
          </T>
        ) : null}
      </View>
      {busy ? null : unavailable ? (
        <T variant="meta" className="text-[13px]">
          {unavailable.short}
        </T>
      ) : lost ? (
        <T className="font-inter-semibold text-[14px]" style={{ color: t.conflict }}>
          Turn on
        </T>
      ) : state ? (
        <ChevronRightIcon size={16} color={t.ink3} />
      ) : (
        <T className="font-inter-semibold text-[14px]" style={{ color: t.accent }}>
          {action}
        </T>
      )}
    </Pressable>
  );
}
