import { MiniMap } from '@/components/map/mini-map';
import { PillButton } from '@/components/pill-button';
import { T, TEXT_SCALE } from '@/components/typography';
import type { MapPoint } from '@/lib/conflicts';
import { usePlaces } from '@/lib/store';
import { useTokens } from '@/lib/use-tokens';
import type { KnownPlace } from '@lifecache/engine';
import { haptic } from '@/lib/preferences';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckIcon, LocateFixedIcon, Trash2Icon } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SIZES = [
  { radiusM: 25, label: 'Room', hint: '25 m' },
  { radiusM: 50, label: 'Building', hint: '50 m' },
  { radiusM: 100, label: 'Block', hint: '100 m' },
  { radiusM: 200, label: 'Campus', hint: '200 m' },
];

/** The presets, plus a place's own size when it isn't one of them, so editing never changes it silently. */
function sizesFor(current?: number) {
  if (current === undefined || SIZES.some((s) => s.radiusM === current)) return SIZES;
  return [{ radiusM: current, label: 'Current', hint: `${current} m` }, ...SIZES].sort((a, b) => a.radiusM - b.radiusM);
}

type Params = { id?: string; lat?: string; lng?: string; radius?: string };

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View className="gap-1.5">
      <T variant="caption" className="ml-1 uppercase">
        {label}
      </T>
      {children}
      {hint ? (
        <T variant="meta" className="ml-1 text-[12.5px] leading-[17px]">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

function Input(props: React.ComponentProps<typeof TextInput>) {
  const t = useTokens();
  return (
    <TextInput
      placeholderTextColor={t.ink3}
      className="h-[50px] rounded-2xl border px-4 border-white/[0.08] bg-white/[0.06]"
      selectionColor={t.accent}
      cursorColor={t.accent}
      maxFontSizeMultiplier={TEXT_SCALE.title}
      style={{ color: t.ink, fontFamily: 'Inter_500Medium', fontSize: 16, paddingVertical: 0, includeFontPadding: false }}
      {...props}
    />
  );
}

const newId = () => `place-${Date.now().toString(36)}`;
const round = (x: number) => Math.round(x * 1e6) / 1e6;

/** Sheet: name a place, set where it is and how big, or delete it. */
export default function PlaceEditor() {
  const params = useLocalSearchParams<Params>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const { places, savePlace, removePlace } = usePlaces();
  const existing = places.find((p) => p.id === params.id);

  const [name, setName] = React.useState(existing?.name ?? '');
  const [aliases, setAliases] = React.useState((existing?.aliases ?? []).join(', '));
  const [radiusM, setRadius] = React.useState(existing?.radiusM ?? (params.radius ? Number(params.radius) : 50));
  const [where, setWhere] = React.useState<{ lat: number; lng: number } | undefined>(
    existing ? { lat: existing.lat, lng: existing.lng } : params.lat && params.lng ? { lat: Number(params.lat), lng: Number(params.lng) } : undefined
  );
  const [locating, setLocating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const useCurrentLocation = async () => {
    setError(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError('Location permission is off. Allow it in Settings, or add the place from a suggestion.');
        return;
      }
      const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setWhere({ lat: round(here.coords.latitude), lng: round(here.coords.longitude) });
      haptic.selection();
    } catch {
      setError("Couldn't get your location. Try again outdoors or near a window.");
    } finally {
      setLocating(false);
    }
  };

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Give the place a name.');
    if (!where) return setError('Set where the place is.');
    const clash = places.find((p) => p.id !== existing?.id && p.name.toLowerCase() === trimmed.toLowerCase());
    if (clash) return setError(`You already have a place called ${clash.name}.`);
    const others = [...new Set(aliases.split(',').map((a) => a.trim()).filter((a) => a && a.toLowerCase() !== trimmed.toLowerCase()))];
    const place: KnownPlace = { id: existing?.id ?? newId(), name: trimmed, ...where, radiusM, ...(others.length ? { aliases: others } : {}) };
    savePlace(place);
    haptic.success();
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, 'Your timeline is rebuilt without it. Visits there become unnamed places you can name again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          removePlace(existing.id);
          router.back();
        },
      },
    ]);
  };

  const preview: MapPoint[] = where
    ? [
        { ...where, tone: 'ok', accuracyM: radiusM },
        { ...where, tone: 'ok', label: name.split(',')[0]!.trim() || 'New place' },
      ]
    : [];

  return (
    <ScrollView
      className="flex-1 bg-background"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 28, gap: 20 }}>
      <View className="gap-1">
        <T variant="title" className="text-[24px] leading-[30px]">
          {existing ? 'Edit place' : 'Name a place'}
        </T>
        <T className="text-[15px] leading-[22px]">Named places let LifeCache say where you were instead of giving coordinates.</T>
      </View>

      {where ? <MiniMap points={preview} height={150} /> : null}

      <Field label="Name">
        <Input value={name} onChangeText={setName} placeholder="Home, Seminar Hall B, Gym…" autoFocus={!existing} returnKeyType="next" accessibilityLabel="Place name" />
      </Field>

      <Field label="Other names" hint="Separated by commas. Notes and messages that use them count as mentioning this place.">
        <Input value={aliases} onChangeText={setAliases} placeholder="Hall B, the seminar hall" accessibilityLabel="Other names" />
      </Field>

      <Field label="Size" hint="How far around the centre still counts as being there.">
        <View className="flex-row gap-2">
          {sizesFor(existing?.radiusM).map((s) => {
            const on = s.radiusM === radiusM;
            return (
              <Pressable
                key={s.radiusM}
                onPress={() => setRadius(s.radiusM)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${s.label}, ${s.hint}`}
                className={on ? 'flex-1 items-center rounded-2xl bg-foreground py-2.5' : 'flex-1 items-center rounded-2xl py-2.5 active:opacity-70 bg-white/[0.07]'}>
                <T className="font-inter-semibold text-[14px]" style={{ color: on ? t.background : t.ink }}>
                  {s.label}
                </T>
                <T className="text-[12px]" style={{ color: on ? t.background : t.ink3, opacity: on ? 0.75 : 1 }}>
                  {s.hint}
                </T>
              </Pressable>
            );
          })}
        </View>
      </Field>

      <Field label="Where" hint={where ? `${where.lat.toFixed(5)}, ${where.lng.toFixed(5)}` : 'Stand at the place and use your current location.'}>
        <Pressable
          onPress={useCurrentLocation}
          disabled={locating}
          accessibilityRole="button"
          className="h-[50px] flex-row items-center justify-center gap-2 rounded-2xl bg-accent/10 active:opacity-70">
          {locating ? <ActivityIndicator color={t.accent} /> : <LocateFixedIcon size={18} color={t.accent} strokeWidth={2.2} />}
          <T className="font-inter-semibold text-[15px]" style={{ color: t.accent }}>
            {where ? 'Move to my current location' : 'Use my current location'}
          </T>
        </Pressable>
      </Field>

      {error ? (
        <T className="text-[14px] leading-5" style={{ color: t.conflict }} accessibilityLiveRegion="polite">
          {error}
        </T>
      ) : null}

      <View className="gap-2.5">
        <PillButton label="Save place" icon={CheckIcon} onPress={save} />
        {existing ? <PillButton label="Delete place" kind="ghost" icon={Trash2Icon} onPress={remove} /> : null}
      </View>
    </ScrollView>
  );
}
