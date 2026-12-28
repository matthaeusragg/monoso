import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import colors from '@/constants/nativewindColors';
import type { ComponentProps } from 'react';
import { ScrollView, Text, TouchableOpacity, useColorScheme } from 'react-native';

export type TagButton = {
  label: string;
  icon?: Extract<ComponentProps<typeof IconSymbol>['name'], string>;
  disabled?: boolean;
  destructive?: boolean;
  onPress: () => void;
};

export function TagButtonRow({ buttons }: { buttons: TagButton[] }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return (
    <ScrollView horizontal className="self-stretch" contentContainerClassName="gap-2 py-1"
      showsHorizontalScrollIndicator={false}>
      {buttons.map(({ label, icon, disabled, destructive, onPress }) => {
        const color = colors[scheme].content[destructive ? 'negative' : 'primary'];
        return (
          <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
            className={`min-h-11 shrink-0 flex-row items-center justify-center gap-1.5 self-start rounded-full border border-light-outline-default bg-light-surface-sunken px-4 dark:border-dark-outline-default dark:bg-dark-surface-elevated${disabled ? ' opacity-50' : ''}`}>
            {icon && <IconSymbol name={icon} size={16} color={color} />}
            <Text className={className.text.subheading2} style={destructive ? { color } : undefined} numberOfLines={1}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
