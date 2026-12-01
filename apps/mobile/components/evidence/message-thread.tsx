import { T } from '@/components/typography';
import { cn } from '@/lib/utils';
import { localClock, type Observation } from '@lifecache/engine';
import { PaperclipIcon } from 'lucide-react-native';
import * as React from 'react';
import { View } from 'react-native';
import { useTokens } from '@/lib/use-tokens';

/** The message in its chat, with neighbours for context; the evidence itself is highlighted. */
export function MessageThread({ messages, focusId, tz }: { messages: Observation[]; focusId: string; tz: number }) {
  const t = useTokens();
  return (
    <View className="gap-2">
      {messages.map((m) => {
        const mine = m.meta.outgoing === true;
        const focus = m.id === focusId;
        return (
          <View key={m.id} className={cn('max-w-[84%] gap-1 rounded-[18px] px-3.5 py-2.5', mine ? 'self-end bg-accent/15' : 'self-start bg-white/[0.07]', focus ? 'border-[1.5px] border-accent' : 'opacity-60')}>
            {!mine ? <T className="font-inter-semibold text-[12.5px] text-foreground/70">{String(m.meta.sender)}</T> : null}
            {m.meta.attachment ? (
              <View className="flex-row items-center gap-1.5">
                <PaperclipIcon size={13} color={t.ink2} />
                <T className="text-[14px] leading-5 text-foreground" numberOfLines={1}>{String(m.meta.attachment)}</T>
              </View>
            ) : null}
            {m.text ? <T className="text-[15px] leading-[21px] text-foreground">{m.text}</T> : null}
            <T variant="meta" className="self-end text-[11.5px]">{localClock(m.time.at, tz)}</T>
          </View>
        );
      })}
    </View>
  );
}
