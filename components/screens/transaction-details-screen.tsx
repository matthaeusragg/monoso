import { useTransactions } from "@/context/transaction-context";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";

import CustomHeader from "@/components/elements/custom-header";
import TransactionEditor from "@/components/groups/transaction-editor";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { className } from "@/constants/classNames";
import colors from "@/constants/nativewindColors";
import { isDeepEqualTransaction, validateTransaction } from "@/functions/handling";
import { useConfirmBackNavigation } from "@/hooks/use-confirm-back-navigation";
import { Transaction } from "@/types/models";
import React, { useState } from "react";
import { Alert, Text, TouchableOpacity, useColorScheme, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderIconButton } from '@/components/navigation/header-icon-button';

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets(); // used to manually add space for the tabbar for short screens

  const { updateTransactions, removeTransaction, getTransaction } = useTransactions();

  const colorSchemeKey = useColorScheme() === 'dark' ? 'dark' : 'light';

  const [transaction, setTransaction] = useState(() =>
    getTransaction(id)
  );

  const hasChanges = !isDeepEqualTransaction(transaction, getTransaction(id));

  // intercept router.back()
  useConfirmBackNavigation(hasChanges);

  if (!transaction) return <Text>Transaction not found.</Text>;

  /**
   * open an alert modal and run removeTransaction(item.id) upon user confirmation
   * @param item The transaction pending deletion
   */
  const handleRemoveTransaction = (item : Transaction) => {
    Alert.alert(
      "Delete transaction?",
      `Are you sure you want to delete the transaction ${item.name}?`,
      [
        {text: "Cancel", style: "cancel"},
        {text: "Delete", style: "destructive", onPress: () => {
          removeTransaction(item.id);
          setTransaction(undefined); // necessary so that after the delete alert, no "Discard changes?" alert appears
          router.back();
        }}
      ]
    )
  };

  return (
    <>
    <Stack.Screen options={{title: `${transaction.name}`}}/>
    <KeyboardAwareScrollView className="flex-1 px-4 bg-light-surface-main dark:bg-dark-surface-main" style={{paddingTop: insets.top}}>
      <CustomHeader name="Transaction Details" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
        <TouchableOpacity
          className={className.button.secondary}
          onPress={() => {
            handleRemoveTransaction(getTransaction(id) ?? transaction); // transaction would do as well, but I think it is slightly cleaner to show the old name before any edits on the delete alert
          }}
        >
          <View className="px-3 py-2">
          <IconSymbol
            name="delete"
            size={28}
            color={ colors[colorSchemeKey].content.negative}
          />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          className={ hasChanges ? className.button.primary : className.button.secondary}
          onPress={() => {
            if (hasChanges && transaction) {
              // validate transaction before saving. If invalid, show an alert and exit the function early without saving the transaction
              const { isValid, message } = validateTransaction(transaction);
              if (!isValid) {
                alert(`Failed saving transaction: ${message}`);
                return;
              }
              // if transaction is valid, save it
              updateTransactions(transaction);
            }
            router.back();
          }}
        >
          <View className="px-3 py-2">
          <IconSymbol
            name="done"
            size={28}
            color={ colors[colorSchemeKey].content.primary}
          />
          </View>
        </TouchableOpacity>
      </CustomHeader>

      <TransactionEditor style={{paddingBottom: insets.bottom+25}} transaction={transaction} setTransaction={setTransaction}/>
    </KeyboardAwareScrollView>
    </>
  );
}
