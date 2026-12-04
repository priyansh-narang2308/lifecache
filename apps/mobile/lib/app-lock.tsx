import { Spark } from '@/components/brand/spark';
import { PillButton } from '@/components/pill-button';
import { T } from '@/components/typography';
import { haptic, preferences, setPreference, usePreferences } from '@/lib/preferences';
import * as LocalAuthentication from 'expo-local-authentication';
import { LockIcon } from 'lucide-react-native';
import * as React from 'react';
import { Alert, AppState, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

/** Leaving the app for less than this doesn't lock it: picking a file or answering a text shouldn't. */
const GRACE_MS = 30_000;

/** What the phone calls its unlock, for labels: "Face ID", "Touch ID", "fingerprint". */
async function unlockName(): Promise<string> {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const finger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
  if (Platform.OS === 'ios') return face ? 'Face ID' : finger ? 'Touch ID' : 'passcode';
  return finger ? 'fingerprint' : face ? 'face unlock' : 'screen lock';
}

/** Asks the phone to confirm it's you: biometrics, or the device passcode as a fallback. */
async function authenticate(prompt: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: prompt,
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/**
 * Turns the app lock on or off. Turning it on needs a phone with a passcode or biometrics,
 * and a successful unlock first, so nobody can lock themselves out by accident.
 */
export async function setAppLock(on: boolean): Promise<void> {
  if (!on) {
    if (await authenticate('Turn off the LifeCache lock')) setPreference('appLock', false);
    return;
  }
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) {
    Alert.alert(
      'Set a screen lock first',
      'LifeCache uses your phone’s own lock. Add a passcode, Face ID or fingerprint in the phone’s settings, then try again.'
    );
    return;
  }
  if (await authenticate('Turn on the LifeCache lock')) {
    setPreference('appLock', true);
    haptic.success();
  }
}

/** The name of this phone's unlock, for the Privacy row ("Face ID", "fingerprint"…). */
export function useUnlockName(): string {
  const [name, setName] = React.useState('Face ID');
  React.useEffect(() => {
    unlockName()
      .then(setName)
      .catch(() => {});
  }, []);
  return name;
}

/**
 * Covers the app until you unlock it, when the lock is on: at launch, and when you come back
 * after more than 30 seconds away. Drawn over everything, so nothing shows through.
 */
export function AppLockGate() {
  const { appLock } = usePreferences();
  const [locked, setLocked] = React.useState(() => preferences().appLock);
  const leftAt = React.useRef<number | null>(null);
  const prompting = React.useRef(false);
  const name = useUnlockName();

  const unlock = React.useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    const ok = await authenticate('Unlock LifeCache');
    prompting.current = false;
    if (ok) {
      haptic.success();
      setLocked(false);
    }
  }, []);

  React.useEffect(() => {
    if (!appLock) setLocked(false);
  }, [appLock]);

  React.useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (!preferences().appLock) return;
      // The unlock prompt itself makes the app inactive, so only a real trip to the background counts.
      if (state === 'background') leftAt.current = Date.now();
      if (state === 'active' && leftAt.current !== null) {
        if (Date.now() - leftAt.current > GRACE_MS) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => subscription.remove();
  }, []);

  // Ask straight away whenever the lock comes up, as banking apps do.
  React.useEffect(() => {
    if (locked) unlock();
  }, [locked, unlock]);

  if (!locked) return null;
  return (
    <Animated.View
      exiting={FadeOut.duration(220)}
      style={StyleSheet.absoluteFill}
      className="z-50 bg-background">
      <View className="flex-1 items-center justify-center gap-5 px-8">
        <Spark size={72} />
        <View className="items-center gap-2">
          <T variant="title" className="text-center text-[26px]">
            LifeCache is locked
          </T>
          <T className="text-center text-[15px] leading-[22px]">
            Your days stay private. Unlock with {name} to continue.
          </T>
        </View>
      </View>
      <View className="px-6 pb-16">
        <PillButton label={`Unlock with ${name}`} icon={LockIcon} onPress={unlock} />
      </View>
    </Animated.View>
  );
}
