import colors from '@/constants/nativewindColors';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Picker, PickerProps } from '@react-native-picker/picker';
import React from 'react';

interface StyledPickerProps extends PickerProps {
  color?: string;
}

const StyledPicker = ({children, color, ...props}  : StyledPickerProps) => {
  const colorScheme = useColorScheme();
  const pickerColor = color ?? colors[colorScheme === 'dark' ? 'dark' : 'light'].content.primary;
  return (
    <Picker
        style={{
            color: pickerColor,
        }}
        dropdownIconColor={pickerColor}
        {...props}
      >
        {children}
      </Picker>
  );
};

// this way, StyledPicker.Item is exactly the same as Picker.Item in files using StyledPicker
StyledPicker.Item = Picker.Item;

export default StyledPicker;
