import Storage from 'expo-sqlite/kv-store';
import * as React from 'react';

const SEEN_KEY = 'lifecache.intro.seen.v1';
const ONBOARDED_KEY = 'lifecache.onboarded.v1';

/** What is drawn over the app: the launch animation, the onboarding cards, or nothing. */
export type IntroPhase = 'launch' | 'onboarding' | null;

type IntroState = {
  phase: IntroPhase;
  /** True while the onboarding cards still follow the launch animation (first launch). */
  onboardingNext: boolean;
  /** Called by the animation's "Get started" button: onboarding follows, the first time only. */
  finishLaunch: () => void;
  /** Called when the onboarding cards are done or skipped. */
  finishOnboarding: () => void;
  /** Show the launch animation again (Settings → Replay launch animation). */
  replay: () => void;
};

const IntroContext = React.createContext<IntroState | null>(null);

/** Plays the launch animation and onboarding on first launch only; later launches open straight into the app. */
export function IntroProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = React.useState<IntroPhase>(() =>
    Storage.getItemSync(SEEN_KEY) === '1' ? null : 'launch'
  );
  const value = React.useMemo<IntroState>(
    () => ({
      phase,
      onboardingNext: Storage.getItemSync(ONBOARDED_KEY) !== '1',
      finishLaunch: () => {
        Storage.setItemSync(SEEN_KEY, '1');
        setPhase(Storage.getItemSync(ONBOARDED_KEY) === '1' ? null : 'onboarding');
      },
      finishOnboarding: () => {
        Storage.setItemSync(ONBOARDED_KEY, '1');
        setPhase(null);
      },
      replay: () => setPhase('launch'),
    }),
    [phase]
  );
  return <IntroContext.Provider value={value}>{children}</IntroContext.Provider>;
}

export function useIntro(): IntroState {
  const ctx = React.useContext(IntroContext);
  if (!ctx) throw new Error('useIntro must be used inside <IntroProvider>');
  return ctx;
}
