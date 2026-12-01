import { PillButton } from '@/components/pill-button';
import { T } from '@/components/typography';
import { Stack, useRouter } from 'expo-router';
import * as React from 'react';
import { View } from 'react-native';

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <View className="flex-1 items-center justify-center gap-4 bg-background px-6">
        <T variant="headline">This screen doesn't exist.</T>
        <PillButton label="Go to Ask" onPress={() => router.replace('/')} />
      </View>
    </>
  );
}
