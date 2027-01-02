import { Tabs } from 'expo-router';
import { Label } from 'expo-router/react-navigation';

import { HapticTab } from '@/components/navigation/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useAppTheme } from '@/hooks/use-app-theme';

const Layout = () => {
  const theme = useAppTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.content.accent,
        tabBarInactiveTintColor: theme.content.tertiary,
        tabBarLabel: ({ color, focused, position, children }) => (
          <Label
            tintColor={color}
            style={[
              position === 'beside-icon'
                ? { fontSize: 13, lineHeight: 24, marginStart: 5, marginEnd: 12 }
                : { fontSize: 10 },
              { fontWeight: focused ? '700' : '500' },
            ]}
          >
            {children}
          </Label>
        ),
        tabBarStyle: {
          backgroundColor: theme.theme.card,
          borderTopColor: theme.theme.border,
        },
        headerShown: false,
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => <IconSymbol size={28} name="house.fill" color={focused ? theme.content.accent : theme.content.tertiary} />,
        }}
      />
      <Tabs.Screen
        name="analysis"
        options={{
          title: 'Analysis',
          tabBarIcon: ({ focused }) => <IconSymbol size={28} name="chart.bar.fill" color={focused ? theme.content.accent : theme.content.tertiary} />,
        }}
      />
      <Tabs.Screen
        name="groups"
        options={{
          title: 'Groups',
          tabBarIcon: ({ focused }) => <IconSymbol size={28} name="person.3.fill" color={focused ? theme.content.accent : theme.content.tertiary} />,
        }}
      />
    </Tabs>
  );
}

export default Layout;
