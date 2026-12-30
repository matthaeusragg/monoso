import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { ComponentProps } from 'react';
import { ScrollView, Text } from 'react-native';

export type TagButton = {
  label: string;
  icon?: Extract<ComponentProps<typeof IconSymbol>['name'], string>;
  disabled?: boolean;
  destructive?: boolean;
  selected?: boolean;
  onPress: () => void;
};

export function TagActionButton({ label, icon, disabled, destructive, selected, onPress, compact = false }: TagButton & { compact?: boolean }) {
  const themeColors = useAppTheme();
  const color = themeColors.content[disabled ? 'disabled' : destructive ? 'error' : 'primary'];
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled, selected }} aria-pressed={selected} disabled={disabled} onPress={onPress}
    className={`min-h-11 shrink-0 flex-row items-center justify-center gap-1.5 self-start rounded-full border ${className.outline.control} ${className.surface.press} ${selected && !disabled ? className.surface.selected : className.surface.inset} ${compact ? 'px-3' : 'px-4'}`}>
    {selected && <IconSymbol name="checkmark" size={16} color={disabled ? color : themeColors.content.accent} />}
    {icon && <IconSymbol name={icon} size={16} color={color} />}
    <Text className={className.text.subheading2} style={{ color }} numberOfLines={1}>{label}</Text>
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
