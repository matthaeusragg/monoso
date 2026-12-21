import { useNavigation } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { Alert } from "react-native";

/**
 * @param shouldPrevent - Boolean indicating if the back action should be intercepted
 * @param title - Alert title
 * @param message - Alert message
 */
export const useConfirmBackNavigation = (
  shouldPrevent: boolean,
  title = 'Discard changes?',
  message = 'You have unsaved changes. Are you sure you want to leave?'
) => {
    const navigation = useNavigation() as any;
    const allowNextRemoval = useRef(false);
    const allowNextNavigation = useCallback(() => {
      allowNextRemoval.current = true;
    }, []);
    const confirmBack = useCallback((onBack: () => void) => {
      if (!shouldPrevent) {
        onBack();
        return;
      }
      Alert.alert(title, message, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => {
            allowNextRemoval.current = true;
            onBack();
          },
        },
      ]);
    }, [shouldPrevent, title, message]);
      useEffect(() => {
        const unsubscribe = navigation.addListener('beforeRemove', (e) => {
          if (allowNextRemoval.current) {
            allowNextRemoval.current = false;
            return;
          }
          if (!shouldPrevent) {
            // If no changes, just let the navigation happen
            return;
          }
    
          // Prevent default behavior of leaving the screen
          e.preventDefault();
    
          // Prompt the user
          Alert.alert(
            title,
            message,
            [
              { text: "Cancel", style: 'cancel', onPress: () => {} },
              {
                text: 'Discard',
                style: 'destructive',
                // If they confirm, manually dispatch the action we prevented
                onPress: () => {
                  allowNextRemoval.current = true;
                  navigation.dispatch(e.data.action);
                },
              },
            ]
          );
        });
    
        return unsubscribe;
      }, [navigation, shouldPrevent, title, message]);
      return { confirmBack, allowNextNavigation };
}
