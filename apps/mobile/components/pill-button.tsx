import { TEXT_SCALE } from '@/components/typography';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/preferences';
import type { LucideIcon } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { useTokens } from '@/lib/use-tokens';

/** Luma-style pill button: solid white primary or translucent ghost. */
export function PillButton({
  label,
  onPress,
  kind = 'primary',
  icon: Icon,
  loading,
  className,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost';
  icon?: LucideIcon;
  loading?: boolean;
  className?: string;
}) {
  const t = useTokens();
  const primary = kind === 'primary';
  // Primary is a white pill, so its label is the background's near-black.
  const fg = primary ? t.background : t.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={loading}
      onPress={() => {
        haptic.light();
        onPress();
      }}
      className={cn(
        'h-[52px] flex-row items-center justify-center gap-2 rounded-full px-6 active:opacity-90',
        primary ? 'bg-foreground' : 'bg-white/[0.08]',
        className,
      )}>
      {loading ? <ActivityIndicator color={fg} /> : Icon ? <Icon size={18} color={fg} strokeWidth={2.2} /> : null}
      <Text maxFontSizeMultiplier={TEXT_SCALE.label} style={{ fontFamily: 'Inter_600SemiBold', fontSize: 16, color: fg }}>
        {label}
      </Text>
    </Pressable>
  );
}
