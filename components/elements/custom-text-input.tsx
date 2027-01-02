import { IconSymbol } from "@/components/ui/icon-symbol";
import { useAppTheme } from "@/hooks/use-app-theme";
import { className } from "@/constants/classNames";
import { useRef, useState, type ComponentRef } from "react";
import { TextInputProps, View } from "react-native";
import TextInput from "@/components/elements/themed-text-input";
import TouchableOpacity from "@/components/elements/themed-touchable-opacity";

type CustomTextInputProps = TextInputProps & { onConfirm?: () => Promise<boolean> };

export default function CustomTextInput({ value, onChangeText, onConfirm, editable = true, ...props }: CustomTextInputProps) {
  const theme = useAppTheme();
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const hasValue = !!value;

  const enterEditMode = () => {
    setIsEditing(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const exitEditMode = () => {
    setIsEditing(false);
    inputRef.current?.blur();
  };

  const confirmEdit = async () => {
    if (!onConfirm || await onConfirm()) exitEditMode();
  };

  return (
    <View className="flex-row items-center">
      <TouchableOpacity
        activeOpacity={1}
        disabled={!editable}
        onPress={enterEditMode}
        className="flex-1"
      >
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={() => void confirmEdit()}
          onBlur={onConfirm ? undefined : exitEditMode}
          returnKeyType="done"
          editable={editable && isEditing}
          {...props}
          disabledTone={!editable}
          className={`
            p-3 rounded-xl mb-3 mt-1 
            text-light-content-primary dark:text-dark-content-primary
            ${isEditing || !hasValue ? `border ${className.outline.control} ${className.surface.inset} focus:border-light-outline-focus dark:focus:border-dark-outline-focus` : "border-0"}
          `}

        />
      </TouchableOpacity>

      {/* ICON AREA */}
      {(hasValue || (isEditing && !!onConfirm)) && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={isEditing ? 'Confirm edit' : 'Edit text'}
          disabled={!editable}
          onPress={isEditing ? () => void confirmEdit() : enterEditMode}
          className="ml-2 min-h-11 min-w-11 items-center justify-center"
        >
          <IconSymbol size={22} name={isEditing ? "checkmark" : "pencil"}
            color={editable ? theme.content.accent : theme.content.disabled} />
        </TouchableOpacity>
      )}
    </View>
  );
}
