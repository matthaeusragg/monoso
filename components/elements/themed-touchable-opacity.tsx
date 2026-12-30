import { TouchableOpacity, TouchableOpacityProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

// Press feedback keeps foreground ink opaque, including on solid accent fills.
export default function ThemedTouchableOpacity({ className, ...props }: TouchableOpacityProps) {
  return <TouchableOpacity
    // activeOpacity={1}
    className={twMerge('active:scale-[0.98]', className)}
    {...props}
  />;
}
