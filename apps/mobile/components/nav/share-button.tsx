import { Frosted } from '@/components/frosted';
import { haptic } from '@/lib/preferences';
import { useTokens } from '@/lib/use-tokens';
import { ShareIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Frosted round share button floating at the top-right, paired with `BackButton`. */
export function ShareButton({
  onPress,
  label = 'Share summary',
}: {
  onPress: () => void;
  label?: string;
}) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        position: 'absolute',
        top: insets.top + 6,
        right: 16,
        zIndex: 10,
        borderRadius: 999,
        overflow: 'hidden',
      }}>
      <Pressable
        onPress={() => {
          haptic.light();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={label}>
        <Frosted
          intensity={30}
          fill="rgba(30,30,34,0.6)"
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <ShareIcon size={18} color={t.ink} strokeWidth={2.2} />
        </Frosted>
      </Pressable>
    </View>
  );
}
