import WrappedTransactionSectionList from "@/components/containers/wrapped-transaction-section-list";
import CustomHeader from "@/components/elements/custom-header";
import CsvUploadModal from "@/components/input-dialogs/csv-upload-dialog";
import TransactionInputDialog from "@/components/input-dialogs/transaction-input-dialog";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { className } from "@/constants/classNames";
import colors from "@/constants/nativewindColors";
import { useTransactions } from "@/context/transaction-context";

import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Text, TouchableOpacity, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HeaderIconButton } from '@/components/navigation/header-icon-button';

export default function TransactionsTab() {
  const router = useRouter();

  const [addDialogVisible, setAddDialogVisible] = useState(false);
  const [importModalVisible, setImportModalVisible] = useState(false);

  const { transactions } = useTransactions();

  const isDarkMode = useColorScheme() === "dark";

  return (
    <SafeAreaView
      className={className.container}
      // style={{ paddingBottom: insets.bottom }}
    >
      <CustomHeader name="Transactions" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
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
          onPress={() => setImportModalVisible(true)}
        >
          <IconSymbol size={28} name="import" color={ isDarkMode ? colors.dark.content.primary : colors.light.content.primary}/>
        </TouchableOpacity>
      </CustomHeader>

      {/** the component below also works as is with a regular TransactionsSectionList */}
      {transactions.length >0 ? (
        <WrappedTransactionSectionList
        flexibleTransactions={transactions.map((tx) => ({transaction: tx}))}
        onPress={(transaction) => router.push(`/transaction/${transaction.id}`)}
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
    </SafeAreaView>
  );
}
