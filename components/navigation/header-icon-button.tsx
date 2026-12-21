import { className } from '@/constants/classNames';
import colors from '@/constants/nativewindColors';
import { IconSymbol } from '@/components/ui/icon-symbol';
import React from 'react';
import { TouchableOpacity, useColorScheme } from 'react-native';

type HeaderIconButtonProps = {
  label: string;
  icon: 'person.crop.circle' | 'arrow.left';
  onPress: () => void;
};

export function HeaderIconButton({ label, icon, onPress }: HeaderIconButtonProps) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return (
    <TouchableOpacity
      className={icon === 'arrow.left' ? 'min-w-[48px] min-h-[48px] items-center justify-center rounded-full' : className.button.secondary}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <IconSymbol size={26} name={icon} color={colors[scheme].content.primary} />
    </TouchableOpacity>
  );
}
