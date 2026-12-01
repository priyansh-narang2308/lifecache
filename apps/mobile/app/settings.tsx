import { Chip } from '@/components/chip';
import { BackButton } from '@/components/nav/back-button';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { useIntro } from '@/lib/intro';
import { setPreference, usePreferences } from '@/lib/preferences';
import { useTimeline } from '@/lib/store';
import { useTokens } from '@/lib/use-tokens';
import { ENGINE_VERSION } from '@lifecache/engine';
import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import {
  ChartColumnIcon,
  ChevronRightIcon,
  DatabaseIcon,
  FlaskConicalIcon,
  MapPinIcon,
  PlayIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  Volume2Icon,
  type LucideIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** A titled group of rows, as in iOS Settings and Luma. */
function Group({ title, children, footer }: { title: string; children: React.ReactNode; footer?: string }) {
  return (
    <View className="mt-7">
      <T variant="caption" className="mb-2 ml-1 uppercase">
        {title}
      </T>
      <Surface className="overflow-hidden">
        {React.Children.toArray(children).map((child, i) => (
          <View key={i} className={i ? 'border-t border-white/[0.05]' : undefined}>
            {child}
          </View>
        ))}
      </Surface>
      {footer ? (
        <T variant="meta" className="ml-1 mt-2 text-[12.5px] leading-[18px]">
          {footer}
        </T>
      ) : null}
    </View>
  );
}

type RowProps = {
  icon: LucideIcon;
  /** Tile colour behind the icon. */
  tint: string;
  label: string;
  detail?: string;
  /** What sits on the right: a switch or a chip. */
  trailing?: React.ReactNode;
  /** Opens another screen: the row gets a chevron. */
  onPress?: () => void;
  /** A switch row: tapping anywhere on it flips the switch, as in iOS Settings. */
  onToggle?: () => void;
  /** A switch row's state, for screen readers. */
  checked?: boolean;
};

function Row({ icon: Icon, tint, label, detail, trailing, onPress, onToggle, checked }: RowProps) {
  const t = useTokens();
  const body = (
    <View className="min-h-[56px] flex-row items-center gap-3 px-4 py-3">
      <View className="h-8 w-8 items-center justify-center rounded-tile" style={{ backgroundColor: `${tint}26` }}>
        <Icon size={16} color={tint} strokeWidth={2.3} />
      </View>
      <View className="flex-1 gap-0.5">
        <T className="font-inter-medium text-[15px] text-foreground">{label}</T>
        {detail ? (
          <T variant="meta" className="text-[13px] leading-[18px]">
            {detail}
          </T>
        ) : null}
      </View>
      {trailing}
      {onPress ? <ChevronRightIcon size={18} color={t.ink3} /> : null}
    </View>
  );
  const press = onPress ?? onToggle;
  return press ? (
    <Pressable
      onPress={press}
      // A switch row is one switch to a screen reader: "Haptics, switch, on".
      accessibilityRole={onToggle ? 'switch' : 'button'}
      accessibilityState={onToggle ? { checked } : undefined}
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      className="active:opacity-70">
      {body}
    </Pressable>
  ) : (
    body
  );
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (on: boolean) => void; label: string }) {
  const t = useTokens();
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      accessibilityLabel={label}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      trackColor={{ true: t.accent, false: 'rgba(255,255,255,0.14)' }}
      thumbColor="#FFFFFF"
      ios_backgroundColor="rgba(255,255,255,0.14)"
    />
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const t = useTokens();
  const intro = useIntro();
  const prefs = usePreferences();
  const { dataset } = useTimeline();
  const go = (href: Href) => () => router.push(href);

  const replayIntro = () => {
    if (router.canGoBack()) router.back();
    intro.replay();
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 64, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}>
        <T variant="title">Settings</T>

        <Group title="Feel">
          <Row
            icon={SmartphoneIcon}
            tint={t.accent}
            label="Haptics"
            detail="A light tap when you press, choose or save"
            onToggle={() => setPreference('haptics', !prefs.haptics)}
            checked={prefs.haptics}
            trailing={<Toggle label="Haptics" value={prefs.haptics} onChange={(on) => setPreference('haptics', on)} />}
          />
          <Row
            icon={Volume2Icon}
            tint="#3DD6B0"
            label="Launch sound"
            detail="A soft chime as the app opens. Silent mode always wins."
            onToggle={() => setPreference('sound', !prefs.sound)}
            checked={prefs.sound}
            trailing={<Toggle label="Launch sound" value={prefs.sound} onChange={(on) => setPreference('sound', on)} />}
          />
        </Group>

        <Group
          title="Your data"
          footer={
            dataset?.synthetic
              ? 'The demo day is made up, so you can try LifeCache without your own data. Everything shown from it is labelled.'
              : undefined
          }>
          <Row
            icon={dataset?.synthetic ? FlaskConicalIcon : DatabaseIcon}
            tint={t.conflict}
            label="Showing"
            detail={!dataset ? 'Nothing loaded yet' : dataset.synthetic ? `${dataset.label}’s demo day` : dataset.label}
            trailing={
              dataset ? (
                <Chip
                  kind={dataset.synthetic ? 'neutral' : 'ok'}
                  label={dataset.synthetic ? 'Synthetic' : 'Your phone'}
                  icon={dataset.synthetic ? FlaskConicalIcon : undefined}
                />
              ) : null
            }
          />
          <Row icon={MapPinIcon} tint="#3DD6B0" label="Places" onPress={go('/places')} />
          {/* A tab: go back to the tabs and select it, rather than stacking it over Settings. */}
          <Row icon={ShieldCheckIcon} tint={t.ok} label="Privacy" onPress={() => router.dismissTo('/privacy')} />
        </Group>

        <Group title="About">
          <Row icon={ChartColumnIcon} tint={t.accent} label="How accurate is LifeCache?" onPress={go('/benchmark')} />
          <Row icon={PlayIcon} tint="#FF7A90" label="Replay launch animation" onPress={replayIntro} />
        </Group>

        <T variant="meta" className="mt-8 text-center text-[12.5px]">
          LifeCache {Constants.expoConfig?.version ?? ''} · engine {ENGINE_VERSION}
        </T>
        <T variant="meta" className="mt-1 text-center text-[12.5px]">
          Everything runs on this phone.
        </T>
      </ScrollView>
      <BackButton />
    </View>
  );
}
