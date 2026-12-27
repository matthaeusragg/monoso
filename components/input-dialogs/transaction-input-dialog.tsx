import TransactionEditor from "@/components/groups/transaction-editor";
import { useTransactions } from "@/context/transaction-context";
import { validateTransaction } from "@/functions/handling";
import { Transaction } from "@/types/models";
import { randomUUID } from "expo-crypto";
import React, { useState } from "react";
import { Platform } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import InputDialog from "./input-dialog";

export default function TransactionInputDialog({
  visible,
  onCancel,
  onSubmit,
} : {
  visible : boolean;
  onCancel: (...args: any[]) => any;
  onSubmit: (...args: any[]) => any;
}
) {

  const default_transaction = {
    id: "",
    name: "",
    amount: "",
    timestamp: new Date().toISOString(),
    category_id: "automatic",
    currency: "EUR",
    beneficiary: "",
    payment_reference: "",
    further_information: "",
    handling_type: "regular",
  }

  const [transaction, setTransaction] = useState<Transaction>(default_transaction);

  const {addTransactions} = useTransactions();

  const reset = () => {
    setTransaction(default_transaction);
  };

  return (
    <InputDialog 
      visible={visible} 
      title="Add transaction" 
      onCancel={() => { onCancel();reset(); }} 
      onSubmit={() => {
                // validate transaction before adding. If invalid, show an alert and exit the function early without adding the transaction
                const { isValid, message } = validateTransaction(transaction);
                if (!isValid) {
                  alert(`Failed adding transaction: ${message}`);
                  return;
                }
                // if transaction is valid, add it
                addTransactions({
                  ...transaction,
                  id: Platform.OS === "web" ? Date.now().toString() : randomUUID(),
                });
                onSubmit();
                reset();
              }}>
      <KeyboardAwareScrollView>
        <TransactionEditor
          transaction={transaction} 
          setTransaction={setTransaction}/>
      </KeyboardAwareScrollView>
    </InputDialog>
  );
}
