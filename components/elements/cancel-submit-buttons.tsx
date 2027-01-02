import { className } from '@/constants/classNames';
import { Text, View, ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';
import TouchableOpacity from './themed-touchable-opacity';

interface CancelSubmitButtonsProps extends ViewProps {
  cancelName?: string;
  submitName?: string;
  onCancel: () => void;
  onSubmit: () => void;
}

export default function CancelSubmitButtons({
  cancelName = 'Cancel',
  submitName = 'Submit',
  onCancel,
  onSubmit,
  ...props
}: CancelSubmitButtonsProps) {
  return (
    <View className="mt-4 flex-row justify-between" {...props}>
      <TouchableOpacity accessibilityRole="button" className={twMerge(className.button.secondary, 'flex-1')} onPress={onCancel}>
        <Text className={className.text.paragraph}>{cancelName}</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" className={twMerge(className.button.primary, 'flex-1')} onPress={onSubmit}>
        <Text className={className.text.onAccent}>{submitName}</Text>
      </TouchableOpacity>
    </View>
  );
}
