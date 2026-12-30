import { IconSymbol } from '@/components/ui/icon-symbol';
import colors from '@/constants/nativewindColors';
import type { ComponentProps } from 'react';
import { Text, TouchableOpacity, useColorScheme, View } from 'react-native';

export function FloatingActionButton({ label, icon = 'plus', disabled, onPress }: {
  label: string; icon?: ComponentProps<typeof IconSymbol>['name']; disabled?: boolean; onPress: () => void;
}) {
  const theme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} className={`items-center gap-1.5 ${disabled ? 'opacity-50' : ''}`}>
    <View className="h-[72px] w-[72px] items-center justify-center rounded-full bg-light-content-accent shadow-lg dark:bg-dark-content-accent">
      <IconSymbol name={icon} size={38} color={colors[theme].content.onAccent} />
    </View>
    <Text className="rounded-full bg-light-surface-main px-2 py-0.5 text-[10px] font-semibold text-light-content-secondary dark:bg-dark-surface-main dark:text-dark-content-secondary">
      {label}
    </Text>
  </TouchableOpacity>;
}
