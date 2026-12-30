import { className } from '@/constants/classNames';
import { useAppTheme } from '@/hooks/use-app-theme';
import type { ComponentProps } from 'react';
import { TextInput } from 'react-native';
import { twMerge } from 'tailwind-merge';

export default function ThemedTextInput({ className: inputClassName, disabledTone, ...props }: ComponentProps<typeof TextInput> & { disabledTone?: boolean }) {
  const theme = useAppTheme();
  return <TextInput
    placeholderTextColor={theme.content.tertiary}
    cursorColor={theme.content.accent}
    selectionColor={theme.surface.selected}
    selectionHandleColor={theme.content.accent}
    underlineColorAndroid="transparent"
    className={twMerge(inputClassName, (disabledTone ?? props.editable === false) && className.text.disabled)}
    {...props}
  />;
}
