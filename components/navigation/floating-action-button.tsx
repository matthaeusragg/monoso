import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';

export function FloatingActionButton({ label, icon = 'plus', disabled, onPress }: {
  label: string; icon?: ComponentProps<typeof IconSymbol>['name']; disabled?: boolean; onPress: () => void;
}) {
  const theme = useAppTheme();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} className="items-center gap-1.5 rounded-full">
    <View className={`h-[72px] w-[72px] items-center justify-center rounded-full shadow-lg ${className.surface.shadow} ${disabled
      ? className.surface.inset : 'bg-light-content-accent dark:bg-dark-content-accent'}`}>
      <IconSymbol name={icon} size={38} color={disabled ? theme.content.disabled : theme.content.onAccent} />
    </View>
    <Text className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${disabled
      ? `${className.surface.inset} ${className.text.disabled}`
      : 'bg-light-surface-main dark:bg-dark-surface-main text-light-content-secondary dark:text-dark-content-secondary'}`}>
      {label}
    </Text>
  </TouchableOpacity>;
}
