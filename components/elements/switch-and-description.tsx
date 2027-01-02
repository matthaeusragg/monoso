import { className } from '@/constants/classNames';
import { useAppTheme, useThemeScheme } from '@/hooks/use-app-theme';
import React from 'react';
import { Switch, Text, View } from 'react-native';

export default function SwitchAndDescription({ value, setValue, description }: {
  value: boolean;
  setValue: React.Dispatch<React.SetStateAction<boolean>>;
  description: string;
}) {
  const scheme = useThemeScheme();
  const theme = useAppTheme();
  return (
    <View className="flex-row items-center justify-between pb-3">
      <Text className={`flex-1 ${className.text.subheading}`}>{description}</Text>
      <Switch
        accessibilityLabel={description}
        accessibilityState={{ checked: value }}
        trackColor={{ true: theme.content.accent, false: theme.outline.control }}
        ios_backgroundColor={theme.outline.control}
        thumbColor={value ? theme.content.onAccent : theme.surface[scheme === 'dark' ? 'main' : 'elevated']}
        value={value}
        onValueChange={setValue}
      />
    </View>
  );
}
