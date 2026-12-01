import { T } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { haptic } from '@/lib/preferences';
import { PauseIcon, PlayIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

const mmss = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Play / pause with a progress bar. Plays the actual recording file. */
export function VoicePlayer({ source }: { source: number | { uri: string } }) {
  const t = useTokens();
  const player = useAudioPlayer(source, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const duration = status.duration || 0;
  const progress = duration ? Math.min(1, status.currentTime / duration) : 0;

  // expo-audio stays parked at the end once a file finishes; rewind so the next tap replays it.
  React.useEffect(() => {
    if (status.didJustFinish) player.seekTo(0).catch(() => {});
  }, [status.didJustFinish, player]);

  const toggle = async () => {
    haptic.selection();
    if (status.playing) {
      player.pause();
      return;
    }
    // seekTo is async: wait for it, or play() races it and nothing starts.
    if (duration && status.currentTime >= duration - 0.05) await player.seekTo(0).catch(() => {});
    player.play();
  };

  return (
    <View className="flex-row items-center gap-3.5">
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'}
        className="h-12 w-12 items-center justify-center rounded-full bg-src-voice active:opacity-80">
        {status.playing ? <PauseIcon size={20} color="#FFFFFF" fill="#FFFFFF" /> : <PlayIcon size={20} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 2 }} />}
      </Pressable>
      <View className="flex-1 gap-1.5">
        <View className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
          <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: t.ink }} className="rounded-full" />
        </View>
        <View className="flex-row justify-between">
          <T variant="meta" className="text-[12.5px]">{mmss(status.currentTime)}</T>
          <T variant="meta" className="text-[12.5px]">{duration ? mmss(duration) : '–:––'}</T>
        </View>
      </View>
    </View>
  );
}
