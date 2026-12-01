import { Frosted } from '@/components/frosted';
import { useTokens } from '@/lib/use-tokens';
import { useRouter } from 'expo-router';
import { ChevronLeftIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Frosted round back button floating over a full-screen page. */
export function BackButton() {
  const router = useRouter();
  const t = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        position: 'absolute',
        top: insets.top + 6,
        left: 16,
        zIndex: 10,
        borderRadius: 999,
        overflow: 'hidden',
      }}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back">
        <Frosted
          intensity={30}
          fill="rgba(30,30,34,0.6)"
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeftIcon size={22} color={t.ink} strokeWidth={2.3} />
        </Frosted>
      </Pressable>
    </View>
  );
}
