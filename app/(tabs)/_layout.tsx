import { Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/navigation/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import colors from '@/constants/nativewindColors';
import { useColorScheme } from '@/hooks/use-color-scheme';

const Layout = () => {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors[colorScheme ?? 'light'].content.accent,
        tabBarInactiveTintColor: colors[colorScheme ?? 'light'].content.tertiary,
        tabBarStyle: {
          backgroundColor: colors[colorScheme ?? 'light'].theme.card,
          borderTopColor: colors[colorScheme ?? 'light'].theme.border,
        },
        headerShown: false,
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="(analysis)"
        options={{
          title: 'Analyse',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="bar-chart.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="groups"
        options={{
          title: 'Groups',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="person.3.fill" color={color} />,
        }}
      />
    </Tabs>
  );
}

export default Layout;
