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
  selected?: boolean;
  onPress: () => void;
};

export function TagActionButton({ label, icon, disabled, destructive, selected, onPress, compact = false }: TagButton & { compact?: boolean }) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const color = colors[scheme].content[destructive ? 'negative' : selected ? 'onAccent' : 'primary'];
  const surface = selected ? 'border-light-content-accent bg-light-content-accent dark:border-dark-content-accent dark:bg-dark-content-accent'
    : 'border-light-outline-default bg-light-surface-sunken dark:border-dark-outline-default dark:bg-dark-surface-elevated';
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled, selected }} aria-pressed={selected} disabled={disabled} onPress={onPress}
    className={`min-h-11 shrink-0 flex-row items-center justify-center gap-1.5 self-start rounded-full border ${surface} ${compact ? 'px-3' : 'px-4'}${disabled ? ' opacity-50' : ''}`}>
    {icon && <IconSymbol name={icon} size={16} color={color} />}
    <Text className={className.text.subheading2} style={destructive || selected ? { color } : undefined} numberOfLines={1}>{label}</Text>
  </TouchableOpacity>;
}

export function TagButtonRow({ buttons, compact }: { buttons: TagButton[]; compact?: boolean }) {
  return (
    <ScrollView horizontal className="self-stretch" contentContainerClassName="gap-2 py-1"
      showsHorizontalScrollIndicator={false}>
      {buttons.map(button => <TagActionButton key={button.label} {...button} compact={compact} />)}
    </ScrollView>
  );
}
