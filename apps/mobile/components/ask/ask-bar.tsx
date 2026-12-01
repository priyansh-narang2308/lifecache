import { TEXT_SCALE } from '@/components/typography';
import { useTokens } from '@/lib/use-tokens';
import { haptic } from '@/lib/preferences';
import { ArrowUpIcon, SearchIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, TextInput, View } from 'react-native';

/** The large rounded "What happened…" bar on the Ask screen. Submits on return or the arrow button. */
export function AskBar({ onAsk }: { onAsk: (question: string) => void }) {
  const t = useTokens();
  const [text, setText] = React.useState('');
  const question = text.trim();

  const submit = () => {
    if (!question) return;
    haptic.light();
    onAsk(question);
    setText('');
  };

  return (
    <View className="h-[60px] flex-row items-center gap-2.5 rounded-full border pl-5 pr-2 border-white/[0.08] bg-white/[0.06]">
      <SearchIcon size={19} color={t.ink3} strokeWidth={2.2} />
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        placeholder="What happened…"
        placeholderTextColor={t.ink3}
        returnKeyType="search"
        enablesReturnKeyAutomatically
        autoCorrect
        accessibilityLabel="Ask about a moment"
        maxFontSizeMultiplier={TEXT_SCALE.title}
        selectionColor={t.accent}
        cursorColor={t.accent}
        style={{
          flex: 1,
          height: '100%',
          paddingVertical: 0, // Android's default padding pushes the text off centre
          includeFontPadding: false,
          color: t.ink,
          fontFamily: 'Inter_500Medium',
          fontSize: 17,
        }}
      />
      <Pressable
        onPress={submit}
        disabled={!question}
        accessibilityRole="button"
        accessibilityLabel="Ask"
        accessibilityState={{ disabled: !question }}
        className={
          question
            ? 'h-11 w-11 items-center justify-center rounded-full bg-foreground active:opacity-80'
            : 'h-11 w-11 items-center justify-center rounded-full bg-foreground/10'
        }>
        <ArrowUpIcon size={20} color={question ? t.background : t.ink3} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}
