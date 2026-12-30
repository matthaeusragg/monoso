import { useAppTheme } from '@/hooks/use-app-theme';
import { PlatformPressable } from 'expo-router/react-navigation';
import type { ComponentProps } from 'react';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function HapticTab(props: ComponentProps<typeof PlatformPressable>) {
  const theme = useAppTheme();
  return (
    <PlatformPressable
      {...props}
      pressColor={theme.surface.selected}
      pressOpacity={1}
      hoverEffect={{ color: theme.surface.selected, hoverOpacity: 0.35, activeOpacity: 0.65 }}
      onPressIn={(ev) => {
        if (Platform.OS === 'ios') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        props.onPressIn?.(ev);
      }}
    />
  );
}
