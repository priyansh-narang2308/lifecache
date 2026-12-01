import { PillButton } from '@/components/pill-button';
import { SourceTile } from '@/components/source-tile';
import { Surface } from '@/components/surface';
import { T } from '@/components/typography';
import { android } from '@/modules/lifecache-android';
import { useSources } from '@/lib/store';
import { useTokens } from '@/lib/use-tokens';
import type { Source } from '@lifecache/engine';
import { haptic } from '@/lib/preferences';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckIcon, ExternalLinkIcon } from 'lucide-react-native';
import * as React from 'react';
import { AppState, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Android access that has no permission prompt: the user switches it on in Settings.
 * Both are "restricted settings" on Android 13+ for apps installed outside the Play Store.
 */
const GUIDES = {
  usage: {
    tile: 'usage' as Source,
    title: 'Turn on app activity',
    why: 'Android keeps a log of which apps you used and when. LifeCache reads it on this phone to show what you were doing, like PowerPoint open just before your presentation. Nothing is uploaded.',
    settings: 'Usage access',
    toggle: 'Permit usage access',
    open: () => android?.openUsageSettings(),
    granted: () => android?.hasUsageAccess() ?? false,
  },
  notifications: {
    tile: 'notification' as Source,
    title: 'Turn on notifications',
    why: 'LifeCache notes the notifications you get from now on, like Rohan’s message at 10:21, as evidence of when things reached you. The log stays on this phone, and only who and when (with a short preview) is kept.',
    settings: 'Notification access',
    toggle: 'Allow notification access',
    open: () => android?.openNotificationSettings(),
    granted: () => android?.hasNotificationAccess() ?? false,
  },
};

type Kind = keyof typeof GUIDES;

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  const t = useTokens();
  return (
    <Surface className="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <View
          className="h-7 w-7 items-center justify-center rounded-full"
          style={{ backgroundColor: t.accent }}>
          <T className="font-inter-bold text-[14px]" style={{ color: t.background }}>
            {n}
          </T>
        </View>
        <T variant="cardTitle" className="flex-1">
          {title}
        </T>
      </View>
      {children}
    </Surface>
  );
}

/**
 * Sheet: walk the user through turning on Android access in Settings. Coming back with
 * it on connects the source and closes the sheet.
 */
export default function AccessGuideScreen() {
  const { source } = useLocalSearchParams<{ source: string }>();
  const kind: Kind = source === 'notifications' ? 'notifications' : 'usage';
  const guide = GUIDES[kind];
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const { connect } = useSources();
  const [granted, setGranted] = React.useState(guide.granted);

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !guide.granted()) return;
      setGranted(true);
      haptic.success();
      await connect(kind);
      router.back();
    });
    return () => subscription.remove();
  }, [connect, guide, kind, router]);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        padding: 20,
        paddingTop: 28,
        paddingBottom: insets.bottom + 28,
        gap: 16,
      }}>
      <View className="flex-row items-center gap-3">
        <SourceTile source={guide.tile} size={40} />
        <T variant="title" className="flex-1 text-[24px] leading-[30px]">
          {guide.title}
        </T>
      </View>
      <T className="text-[15px] leading-[22px]">{guide.why}</T>

      {!android ? (
        <Surface className="p-4">
          <T className="text-[15px] leading-[22px]">
            This needs the installed LifeCache app for Android. Expo Go can’t load it.
          </T>
        </Surface>
      ) : granted ? (
        <Surface kind="evidence" className="flex-row items-center gap-3 p-4">
          <CheckIcon size={18} color={t.ok} strokeWidth={2.6} />
          <T className="flex-1 text-[15px]">{guide.settings} is on. Connecting…</T>
        </Surface>
      ) : (
        <>
          <Step n={1} title={`Open ${guide.settings}`}>
            <T className="text-[15px] leading-[22px]">
              Find LifeCache and turn on{' '}
              <T className="font-inter-semibold text-foreground">{guide.toggle}</T>. Then come back
              here.
            </T>
            <PillButton
              label={`Open ${guide.settings}`}
              icon={ExternalLinkIcon}
              onPress={guide.open}
            />
          </Step>

          <Step n={2} title="If the switch is greyed out">
            <T className="text-[15px] leading-[22px]">
              Android 13 and later block this for apps installed outside the Play Store. Open
              LifeCache’s App info, tap <T className="font-inter-semibold text-foreground">⋮</T> at
              the top right, choose{' '}
              <T className="font-inter-semibold text-foreground">Allow restricted settings</T> and
              confirm. Then do step 1 again.
            </T>
            <PillButton
              label="Open App info"
              kind="ghost"
              icon={ExternalLinkIcon}
              onPress={() => android?.openAppInfo()}
            />
          </Step>
        </>
      )}
    </ScrollView>
  );
}
