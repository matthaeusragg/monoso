import { className } from "@/constants/classNames";
import React, { PropsWithChildren } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { twMerge } from "tailwind-merge";
import CancelSubmitButtons from "../elements/cancel-submit-buttons";

type DialogProps = PropsWithChildren<{
    visible : boolean;
    title? : string;
    onCancel: (...args: any[]) => any;
    onSubmit: (...args: any[]) => any;
    cancelName? : string;
    submitName? : string;
}>

export default function InputDialog({ 
  children,
  visible,
  title,
  onCancel,
  ...props
} : DialogProps) {
  return (
    <Modal visible={visible} transparent onRequestClose={onCancel} animationType="fade">
      <View className="flex-1 justify-center items-center px-4">
        {/* Background overlay */}
        <Pressable
          className="absolute inset-0 bg-light-surface-transparent dark:bg-dark-surface-transparent"
          onPress={onCancel}
        />
        {/* Dialog */}
        <View
          className={`w-[85%] max-h-[90%] rounded-2xl p-6 ${className.surface.raised} shadow-lg ${className.surface.shadow}`}
        >
            {title && (<Text className={twMerge(className.text.heading3, "mb-4")}>
                {title}
            </Text>)}
            
            {children}

        
          <CancelSubmitButtons onCancel={onCancel} {...props}/>
        </View>
      </View>
    </Modal>
  );
}
