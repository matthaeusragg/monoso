import { useAppTheme } from '@/hooks/use-app-theme';
import { Picker, PickerProps } from '@react-native-picker/picker';
import { useState } from 'react';
import { View } from 'react-native';

function StyledPicker({ children, style, itemStyle, onFocus, onBlur, ...props }: PickerProps) {
  const theme = useAppTheme();
  const [focused, setFocused] = useState(false);
  const color = props.enabled === false ? theme.content.disabled : theme.content.primary;
  return (
    <View className="overflow-hidden rounded-xl border" style={{
      borderColor: focused ? theme.content.accent : theme.outline.control,
      backgroundColor: theme.surface.sunken,
    }}>
      <Picker
        style={[{ color, backgroundColor: theme.surface.sunken }, style]}
        itemStyle={[{ color }, itemStyle]}
        dropdownIconColor={color}
        onFocus={event => { setFocused(true); onFocus?.(event); }}
        onBlur={event => { setFocused(false); onBlur?.(event); }}
        {...props}
      >
        {children}
      </Picker>
    </View>
  );
}

StyledPicker.Item = Picker.Item;

export default StyledPicker;
