import { TabBar } from '@/components/nav/tab-bar';
import { Tabs } from 'expo-router';
import * as React from 'react';

/** Four tabs: a floating pill bar on iPhone, a docked bar on Android. */
export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Ask' }} />
      <Tabs.Screen name="days" options={{ title: 'Days' }} />
      <Tabs.Screen name="sources" options={{ title: 'Sources' }} />
      <Tabs.Screen name="privacy" options={{ title: 'Privacy' }} />
    </Tabs>
  );
}
