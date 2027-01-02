import { useAppTheme } from '@/hooks/use-app-theme';
import { useTransactions } from "@/context/transaction-context";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";

import StandardScreen from "@/components/screens/standard-screen";
import TransactionEditor from "@/components/groups/transaction-editor";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { className } from "@/constants/classNames";
import { isDeepEqualTransaction, validateTransaction } from "@/functions/handling";
import { useConfirmBackNavigation } from "@/hooks/use-confirm-back-navigation";
import { Transaction } from "@/types/models";
import React, { useState, type SetStateAction } from "react";
import { Alert, Text } from "react-native";
import TouchableOpacity from "@/components/elements/themed-touchable-opacity";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderIconButton } from '@/components/navigation/header-icon-button';

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { updateTransactions, removeTransaction, getTransaction } = useTransactions();

  const themeColors = useAppTheme();

  const [draft, setDraft] = useState<{ base: Transaction; value: Transaction }>();
  const saved = getTransaction(id);
  const transaction = saved && (draft?.value ?? saved);

  const hasChanges = !!(transaction && draft);

  // intercept router.back()
  const { confirmBack, allowNextNavigation } = useConfirmBackNavigation(hasChanges, () => setDraft(undefined));

  if (!transaction) {
    return (
      <StandardScreen title="Transaction not found" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
        <Text>Transaction not found.</Text>
      </StandardScreen>
    );
  }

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
          setDraft(undefined);
          router.back();
        }}
      ]
    )
  };

  const setTransaction = (update: SetStateAction<Transaction>) => {
    setDraft(current => {
      const base = current?.base ?? transaction;
      const value = typeof update === 'function' ? update(current?.value ?? base) : update;
      return isDeepEqualTransaction(base, value) ? undefined : { base, value };
    });
  };

  return (
    <>
    <Stack.Screen options={{title: `${transaction.name}`}}/>
    <StandardScreen title="Transaction Details" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => confirmBack(() => router.back())} />} headerActions={
      <>
        <TouchableOpacity
          className={className.button.destructive}
          accessibilityRole="button" accessibilityLabel="Delete transaction"
          onPress={() => {
            handleRemoveTransaction(getTransaction(id) ?? transaction); // transaction would do as well, but I think it is slightly cleaner to show the old name before any edits on the delete alert
          }}
        >
          <IconSymbol
            name="trash"
            size={28}
            color={ themeColors.content.error}
          />
        </TouchableOpacity>

        <TouchableOpacity
          className={hasChanges ? className.button.primary : className.button.secondary}
          accessibilityRole="button" accessibilityLabel={hasChanges ? "Save transaction" : "Done"}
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
              setDraft(undefined);
            }
            allowNextNavigation();
            router.back();
          }}
        >
          <IconSymbol
            name="checkmark"
            size={28}
            color={hasChanges ? themeColors.content.onAccent : themeColors.content.primary}
          />
        </TouchableOpacity>
      </>
    }>
      <KeyboardAwareScrollView className="flex-1">
        <TransactionEditor style={{paddingBottom: insets.bottom+25}} transaction={transaction} setTransaction={setTransaction}/>
      </KeyboardAwareScrollView>
    </StandardScreen>
    </>
  );
}
