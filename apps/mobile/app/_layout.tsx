// First, so every network request the app makes is counted (Privacy tab).
import '@/lib/network-watch';
import '@/global.css';

import { LaunchAnimation } from '@/components/intro/launch-animation';
import { Onboarding } from '@/components/intro/onboarding';
import { StateView } from '@/components/state-view';
import { T } from '@/components/typography';
import { AppLockGate } from '@/lib/app-lock';
import { StoreProvider } from '@/lib/store';
import { IntroProvider, useIntro } from '@/lib/intro';
import { RecentProvider } from '@/lib/recent';
import { NAV_THEME, TOKENS } from '@/lib/theme';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { PortalHost } from '@rn-primitives/portal';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colorScheme } from 'nativewind';
import { TriangleAlertIcon } from 'lucide-react-native';
import * as React from 'react';

/**
 * Shown instead of a screen that crashed, anywhere in the app. Nothing is lost: the data
 * is in the database, and "Try again" renders the screen afresh.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <StateView
      icon={TriangleAlertIcon}
      tint={TOKENS.conflict}
      title="Something went wrong"
      body="LifeCache couldn't show this screen. Your data is safe on this phone."
      action={{ label: 'Try again', onPress: retry }}>
      {__DEV__ ? (
        <T variant="meta" className="text-center text-[12px]" selectable>
          {error.message}
        </T>
      ) : null}
    </StateView>
  );
}

// Keep the dark spark splash up until Inter has loaded, so text never flashes in a fallback font.
SplashScreen.preventAutoHideAsync().catch(() => {});

// LifeCache is dark only, whatever the phone's setting.
colorScheme.set('dark');

/** Native bottom sheet for records, conflicts and "Why?": opens at three quarters, drags to full. */
const SHEET = {
  presentation: 'formSheet' as const,
  sheetGrabberVisible: true,
  sheetCornerRadius: 28,
  sheetAllowedDetents: [0.75, 1],
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const ready = fontsLoaded || fontError !== null;

  React.useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <IntroProvider>
      <StoreProvider>
        <RecentProvider>
          <ThemeProvider value={NAV_THEME}>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="evidence/[id]" options={SHEET} />
              <Stack.Screen name="conflict/[id]" options={SHEET} />
              <Stack.Screen name="why/[id]" options={SHEET} />
              <Stack.Screen name="places/edit" options={SHEET} />
              <Stack.Screen name="record" options={SHEET} />
              <Stack.Screen name="access/[source]" options={SHEET} />
            </Stack>
            <PortalHost />
            <IntroOverlay />
            <AppLockGate />
          </ThemeProvider>
        </RecentProvider>
      </StoreProvider>
    </IntroProvider>
  );
}

/** The first-launch animation, then the onboarding cards, drawn over the app. */
function IntroOverlay() {
  const intro = useIntro();
  if (intro.phase === 'launch') return <LaunchAnimation onDone={intro.finishLaunch} fadeOut={!intro.onboardingNext} />;
  if (intro.phase === 'onboarding') return <Onboarding onDone={intro.finishOnboarding} />;
  return null;
}
