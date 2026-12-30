import { useAppTheme } from '@/hooks/use-app-theme';
import { className } from '@/constants/classNames';
import { IconSymbol } from '@/components/ui/icon-symbol';
import React from 'react';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';

type HeaderIconButtonProps = {
  label: string;
  icon: 'person.crop.circle' | 'arrow.left' | 'plus' | 'link' | 'gearshape';
  onPress: () => void;
};

export function HeaderIconButton({ label, icon, onPress }: HeaderIconButtonProps) {
  const themeColors = useAppTheme();
  return (
    <TouchableOpacity
      className={icon === 'person.crop.circle' ? className.button.secondary
        : 'min-w-[48px] min-h-[48px] items-center justify-center rounded-full'}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <IconSymbol size={26} name={icon} color={themeColors.content.primary} />
    </TouchableOpacity>
  );
}
