import { PillButton } from '@/components/pill-button';
import { T } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import { useRouter } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { SearchXIcon } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';

/** A whole-screen message: nothing here, something went wrong. Icon, title, a line of help, an action. */
export function StateView({
  icon: Icon,
  tint,
  title,
  body,
  action,
  children,
}: {
  icon: LucideIcon;
  tint?: string;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
  children?: React.ReactNode;
}) {
  const t = useTokens();
  const colour = tint ?? t.ink2;
  return (
    <View className="flex-1 items-center justify-center gap-5 bg-background px-8">
      <View
        className="h-16 w-16 items-center justify-center rounded-[20px]"
        style={{ backgroundColor: `${colour}1F` }}>
        <Icon size={28} color={colour} strokeWidth={2} />
      </View>
      <View className="items-center gap-1.5">
        <T variant="headline" className="text-center" accessibilityRole="header">
          {title}
        </T>
        <T className="text-center text-[15px] leading-[22px] text-foreground/70">{body}</T>
      </View>
      {action ? <PillButton label={action.label} kind="ghost" onPress={action.onPress} className="self-stretch" /> : null}
      {children}
    </View>
  );
}

/**
 * An event, record, conflict or claim that was open when its data went away (the demo
 * day was reset, a source disconnected, everything deleted).
 */
export function MissingItem({ what }: { what: 'event' | 'record' | 'conflict' | 'claim' }) {
  const router = useRouter();
  return (
    <StateView
      icon={SearchXIcon}
      title={`This ${what} isn't here any more`}
      body="The data it came from was removed or rebuilt. Your timeline shows what's there now."
      action={{ label: 'Back', onPress: () => (router.canGoBack() ? router.back() : router.navigate('/')) }}
    />
  );
}
