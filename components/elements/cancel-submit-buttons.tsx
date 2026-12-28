import React from 'react';
import { Text, TouchableOpacity, View, ViewProps } from 'react-native';

interface CancelSubmitButtonsProps extends ViewProps {
  cancelName?: string;
  submitName?: string;
  onCancel: () => void;
  onSubmit: () => void;
};

const CancelSubmitButtons = ({
    cancelName = 'Cancel',
    submitName = 'Submit',
    onCancel,
    onSubmit,
    ...props
} : CancelSubmitButtonsProps) => {
  return (
   <View className="flex-row justify-between mt-4" {...props}>
        <TouchableOpacity accessibilityRole="button" className="flex-1 mx-1 h-12 px-3 rounded-xl items-center justify-center bg-light-surface-sunken dark:bg-dark-surface-elevated border border-light-outline-default/60 dark:border-dark-outline-default/70 shadow-sm" onPress={onCancel}>
            <Text className="text-base text-light-content-primary dark:text-dark-content-primary">
            {cancelName}
            </Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button" className="flex-1 mx-1 h-12 px-3 rounded-xl items-center justify-center bg-light-surface-sunken dark:bg-dark-surface-elevated border border-light-outline-default/60 dark:border-dark-outline-default/70 shadow-sm"
            onPress={onSubmit}
        >
            <Text className="text-base font-bold text-light-content-primary dark:text-dark-content-primary">
            {submitName}
            </Text>
        </TouchableOpacity>
    </View>
  );
};

export default CancelSubmitButtons;
