import { useAppTheme } from '@/hooks/use-app-theme';
import WrappedTransactionSectionList from "@/components/containers/wrapped-transaction-section-list";
import StandardScreen from "@/components/screens/standard-screen";
import CsvUploadModal from "@/components/input-dialogs/csv-upload-dialog";
import TransactionInputDialog from "@/components/input-dialogs/transaction-input-dialog";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { className } from "@/constants/classNames";
import { useTransactions } from "@/context/transaction-context";

import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Text } from "react-native";
import TouchableOpacity from "@/components/elements/themed-touchable-opacity";
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function TransactionsTab() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [addDialogVisible, setAddDialogVisible] = useState(false);
  const [importModalVisible, setImportModalVisible] = useState(false);

  const { transactions } = useTransactions();

  const themeColors = useAppTheme();

  return (
    <StandardScreen title="Transactions" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />} headerActions={
      <>
        <TouchableOpacity
          className={className.button.secondary}
          onPress={() => setAddDialogVisible(true)}
        >
          <Text className="text-5xl text-light-content-primary dark:text-dark-content-primary">
            +
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          className={className.button.secondary}
          accessibilityRole="button" accessibilityLabel="Import CSV"
          onPress={() => setImportModalVisible(true)}
        >
          <IconSymbol size={28} name="square.and.arrow.down" color={ themeColors.content.primary}/>
        </TouchableOpacity>
      </>
    }>
      {/** the component below also works as is with a regular TransactionsSectionList */}
      {transactions.length >0 ? (
        <WrappedTransactionSectionList
        flexibleTransactions={transactions.map((tx) => ({transaction: tx}))}
        onPress={(transaction) => router.push(`/transaction/${transaction.id}`)}
        contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}
        />
      )
        : (
          <Text className={className.text.paragraph}>
            Add transactions first to see them listed here!
          </Text>
        )}

      <TransactionInputDialog
        visible={addDialogVisible}
        onCancel={() => setAddDialogVisible(false)}
        onSubmit={() => setAddDialogVisible(false)}
      />

      <CsvUploadModal
        visible={importModalVisible}
        onCancel={() => {
          setImportModalVisible(false);
        }}
        onImport={() => {
          setImportModalVisible(false);
        }}
      />
    </StandardScreen>
  );
}
