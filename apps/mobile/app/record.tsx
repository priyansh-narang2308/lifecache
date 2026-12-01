import { PillButton } from '@/components/pill-button';
import { T } from '@/components/typography';
import { keepRecording } from '@/lib/ingest';
import { ai } from '@/modules/lifecache-ai';
import { SOURCES } from '@/lib/sources';
import { useSources } from '@/lib/store';
import { useTokens } from '@/lib/use-tokens';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { haptic } from '@/lib/preferences';
import { useRouter } from 'expo-router';
import * as React from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const BARS = 36;
const RED = '#FF5A5F';

type Phase = 'idle' | 'recording' | 'saving' | 'denied';

/** "0:07", "12:40". */
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Loudness in dB (−60 quiet … 0 loud) as a bar height between 0.08 and 1. */
const level = (db: number | undefined) => Math.max(0.08, Math.min(1, ((db ?? -60) + 60) / 50));

/** Recent loudness as a row of bars, newest on the right. */
function Meter({ levels, colour }: { levels: number[]; colour: string }) {
  return (
    <View className="h-16 flex-row items-center gap-[3px]" accessibilityElementsHidden>
      {Array.from({ length: BARS }, (_, i) => {
        const value = levels[levels.length - BARS + i] ?? 0.08;
        return (
          <View
            key={i}
            style={{
              width: 4,
              height: 64 * value,
              borderRadius: 2,
              backgroundColor: colour,
              opacity: 0.35 + value * 0.65,
            }}
          />
        );
      })}
    </View>
  );
}

/** The big button: a red dot to start, a rounded square to stop. */
function RecordButton({ recording, onPress }: { recording: boolean; onPress: () => void }) {
  const inner = useAnimatedStyle(() => ({
    width: withSpring(recording ? 30 : 62, { damping: 16, stiffness: 220 }),
    height: withSpring(recording ? 30 : 62, { damping: 16, stiffness: 220 }),
    borderRadius: withSpring(recording ? 8 : 31, { damping: 16, stiffness: 220 }),
  }));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={recording ? 'Stop and save' : 'Start recording'}
      className="h-[84px] w-[84px] items-center justify-center rounded-full border-[3px] border-white/90 active:opacity-80">
      <Animated.View style={[{ backgroundColor: RED }, inner]} />
    </Pressable>
  );
}

/** Sheet: record a voice note into LifeCache. Stopping saves it; closing the sheet while recording throws it away. */
export default function RecordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useTokens();
  const { saveRecords } = useSources();
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 80);
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [levels, setLevels] = React.useState<number[]>([]);
  const startedAt = React.useRef(0);

  React.useEffect(() => {
    if (state.isRecording) setLevels((l) => [...l.slice(-BARS + 1), level(state.metering)]);
  }, [state.isRecording, state.metering, state.durationMillis]);

  // Leaving mid-recording discards it, and the audio session goes back to playback only.
  const phaseRef = React.useRef(phase);
  phaseRef.current = phase;
  React.useEffect(
    () => () => {
      if (phaseRef.current === 'recording') recorder.stop().catch(() => {});
      setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    },
    [recorder]
  );

  const start = async () => {
    if (!(await requestRecordingPermissionsAsync()).granted) return setPhase('denied');
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e) {
      // Usually the microphone is busy (a call, another app recording).
      return Alert.alert("Couldn't start recording", e instanceof Error ? e.message : String(e));
    }
    startedAt.current = Date.now();
    setLevels([]);
    setPhase('recording');
    haptic.medium();
  };

  const stop = async () => {
    setPhase('saving');
    try {
      const durationMs = recorder.getStatus().durationMillis;
      await recorder.stop();
      if (!recorder.uri) return setPhase('idle');
      saveRecords('voice', [await keepRecording(recorder.uri, startedAt.current, durationMs)]);
    } catch (e) {
      setPhase('idle');
      return Alert.alert("Couldn't save the recording", e instanceof Error ? e.message : String(e));
    }
    haptic.success();
    router.back();
  };

  const recording = phase === 'recording';
  const colour = SOURCES.voice.colour;

  return (
    <View
      className="flex-1 bg-background"
      style={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 28 }}>
      <View className="gap-1">
        <T variant="title" className="text-[24px] leading-[30px]">
          New voice note
        </T>
        <T className="text-[15px] leading-[22px]">
          Say what happened, where, and with whom. It is saved on this phone with the time you
          started.
        </T>
      </View>

      <View className="flex-1 items-center justify-center gap-6">
        {phase === 'denied' ? (
          <View className="items-center gap-4 px-4">
            <T className="text-center text-[15px] leading-[22px]">
              Microphone access is off. Allow it in Settings to record voice notes.
            </T>
            <PillButton label="Open Settings" kind="ghost" onPress={() => Linking.openSettings()} />
          </View>
        ) : (
          <>
            <T
              className="font-inter-bold text-[56px] leading-[64px] text-foreground"
              style={{ fontVariant: ['tabular-nums'] }}
              accessibilityLabel={`Recorded ${Math.floor(state.durationMillis / 1000)} seconds`}>
              {clock(recording ? state.durationMillis : 0)}
            </T>
            <Meter levels={levels} colour={recording ? colour : t.ink3} />
          </>
        )}
      </View>

      {phase !== 'denied' ? (
        <View className="items-center gap-3">
          {phase === 'saving' ? (
            <View className="h-[84px] items-center justify-center">
              <ActivityIndicator color={t.ink} />
            </View>
          ) : (
            <RecordButton recording={recording} onPress={recording ? stop : start} />
          )}
          <T variant="meta" className="text-[13px]">
            {recording
              ? 'Tap to stop and save'
              : phase === 'saving'
                ? ai
                  ? 'Saving and writing out what you said…'
                  : 'Saving…'
                : 'Tap to record'}
          </T>
        </View>
      ) : null}
    </View>
  );
}
