import { usePreventRemove } from "expo-router";
import { useCallback } from "react";
import { Alert } from "react-native";

export const useConfirmBackNavigation = (
  shouldPrevent: boolean,
  discardChanges: () => void,
  title = 'Discard changes?',
  message = 'You have unsaved changes. Are you sure you want to leave?',
) => {
  const confirmDiscard = useCallback((onDiscard: () => void) => {
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          discardChanges();
          onDiscard();
        },
      },
    ]);
  }, [title, message, discardChanges]);

  const allowNextNavigation = usePreventRemove(shouldPrevent, ({ repeat }) => {
    confirmDiscard(repeat);
  });
  const confirmBack = useCallback((onBack: () => void) => {
    if (!shouldPrevent) {
      onBack();
      return;
    }
    confirmDiscard(() => {
      allowNextNavigation();
      onBack();
    });
  }, [shouldPrevent, confirmDiscard, allowNextNavigation]);

  return { confirmBack, allowNextNavigation };
};
