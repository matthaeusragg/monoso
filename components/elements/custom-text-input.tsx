import { IconSymbol } from "@/components/ui/icon-symbol";
import colors from "@/constants/nativewindColors";
import { useRef, useState, type ComponentRef } from "react";
import { TextInput, TextInputProps, TouchableOpacity, useColorScheme, View } from "react-native";

type CustomTextInputProps = TextInputProps & { onConfirm?: () => Promise<boolean> };

export default function CustomTextInput({ value, onChangeText, onConfirm, editable = true, ...props }: CustomTextInputProps) {
  const isDark = useColorScheme() === "dark";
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
          className={`
            p-3 rounded-xl mb-3 mt-1 
            text-light-content-primary dark:text-dark-content-primary
            ${(isEditing || !hasValue) ? "border border-light-content-primary dark:border-dark-content-primary" : "border-0"}
          `}
          placeholderTextColor={
            isDark
              ? colors.dark.content.tertiary
              : colors.light.content.tertiary
          }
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
          {isEditing ? (
            <IconSymbol
              size={22}
              name="checkmark"
              color={
                isDark
                  ? colors.dark.content.accent
                  : colors.light.content.accent
              }
            />
          ) : (
            <IconSymbol
              size={22}
              name="pencil"
              color={
                isDark
                  ? colors.dark.content.accent
                  : colors.light.content.accent
              }
            />
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}
