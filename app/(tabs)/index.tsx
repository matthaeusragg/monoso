import { Text, useWindowDimensions, View } from 'react-native';

import { CardProps } from '@/components/containers/card';
import CardMasonry from '@/components/containers/card-masonry';
import RecentTransactionsList from '@/components/containers/recent-transactions-list';
import CustomHeader from '@/components/elements/custom-header';
import CsvUploadModal from '@/components/input-dialogs/csv-upload-dialog';
import TransactionInputDialog from '@/components/input-dialogs/transaction-input-dialog';
import { getPeriodDates } from '@/components/navigation/period-navigator';
import { className } from '@/constants/classNames';
import { getPeriodsIndexClosestTo, useAnalytics } from '@/context/analytics-context';
import { useSettings } from '@/context/settings-context';
import { useTransactions } from '@/context/transaction-context';
import { categoryValue } from '@/functions/analytics';
import { spendingComparison } from '@/functions/spending-comparison';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { twMerge } from 'tailwind-merge';

import { numberToFixedLocaleString } from '@/functions/handling';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';

export default function HomeScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [addTransactionDialogVisible, setAddTransactionDialogVisible] = useState(false);
  const [importTransactionsDialogVisible, setImportTransactionsDialogVisible] = useState(false);
  const [now, setNow] = useState(Date.now);

  useFocusEffect(
    useCallback(() => {
      const updateNow = () => setNow(Date.now());
      updateNow();
      const interval = setInterval(updateNow, 60_000);
      return () => clearInterval(interval);
    }, [])
  );

  const {transactions, transactionsHydrated} = useTransactions();


  const {periods} = useAnalytics();
  const {settings} = useSettings();

  const CARDS : CardProps[] = [];
    // ADD TRANSACTION
    CARDS.push(
      { 
        id: 'addTransaction', 
        onPress: () => setAddTransactionDialogVisible(true), 
        children: <><Text className={className.text.strong
        }>Add transaction</Text></> 
    });

    // IMPORT TRANSACTIONS (only if transactions array is empty)
    if(transactions.length === 0) {
      CARDS.push(
        {
          id: 'importTransactions',
          onPress: () => setImportTransactionsDialogVisible(true), 
          children: <><Text className={className.text.strong}>Import transactions</Text></> 
        }
      )
    }

    // THREE RECENT TRANSACTIONS
    if(transactions.length > 0) {
      CARDS.push(
        { 
          id: 'recentTransactions', 
          onPress: () => {router.push(`/transactions`)}, 
          children: <>
            <Text className={`${className.text.subheading2} pt-1 pb-3 text-center`}>Recent transactions</Text>
            <RecentTransactionsList compact={width <= 440} />
          </>,
          className: 'p-[5px]'
      });
    }

    // BALANCE CHANGE OF LAST/CURRENT PERIOD TO CURRENT DATE COMPARED TO AVERAGE ACROSS AT MOST PREVIOUS 12 PERIODS
    if(periods.length >= 2) {
      // computations for balance comparison
      const currentPeriodsIndexMinusOne = getPeriodsIndexClosestTo(periods, new Date(now)) - 1;
      const {start, end} = getPeriodDates(periods, currentPeriodsIndexMinusOne+1); 

      const periodTimePassedFactor = (start && end) ? Math.min(1, Math.max(0, (now - start.getTime()) / (end.getTime() - start.getTime()))) : 1;

      // note: the periodsBalanceChange indices are shifted one down compared to the periodsIndex
      const periodsBalanceChange : {amount: number}[] = [];
      for(let i=1;i<periods.length;i++) {
          const {start: start_i, end: end_i} = getPeriodDates(periods, i);
          periodsBalanceChange.push({
              amount: Math.abs(categoryValue({
                transactions, 
                starttime: start_i?.getTime(), 
                endtime: (start_i && end_i) ? (1-periodTimePassedFactor) * start_i.getTime() + periodTimePassedFactor * end_i.getTime() : undefined, 
                type: "expenses", 
                considerSpread: settings.spreadIrregularTransactions
              }))
          });
      }

      // numberOfPeriodsToConsider excludes the last/current period, so the average is taken across numberOfPeriodsToConsider periods
      const numberOfPeriodsToConsider = Math.min(12, currentPeriodsIndexMinusOne);

      const currentTotal = periodsBalanceChange[currentPeriodsIndexMinusOne].amount;
      const comparison = spendingComparison(currentTotal - (numberOfPeriodsToConsider > 0
        ? periodsBalanceChange.slice(currentPeriodsIndexMinusOne - numberOfPeriodsToConsider, currentPeriodsIndexMinusOne)
          .reduce((sum, item) => sum + item.amount, 0) / numberOfPeriodsToConsider
        : 0), numberOfPeriodsToConsider);
      const comparisonTone = comparison.tone === 'neutral' ? className.text.paragraph : className.text[comparison.tone];

      // BALANCE CHANGE CARD
      CARDS.push(
      { 
        id: 'balanceComparison', 
        onPress: () => {router.push(`/analysis`)}, 
        children: <>
        <Text className={twMerge(className.text.subheading2, "pt-1")}>Expenses comparison</Text>
        <Text className={twMerge(className.text.footnote, "pb-2 text-left")}>
            {numberOfPeriodsToConsider > 0
              ? `Most recent period to date, compared to ${numberOfPeriodsToConsider === currentPeriodsIndexMinusOne ? 'all ' : ''}${numberOfPeriodsToConsider} prior ${numberOfPeriodsToConsider === 1 ? 'period' : 'periods'}.`
              : 'Most recent period to date.'}
        </Text>
        <Text className={twMerge(className.text.strong, "text-right")}>{numberToFixedLocaleString(currentTotal)}</Text>
        <Text className={twMerge(comparisonTone, "text-right text-base font-semibold")}>
          {comparison.label}{'signedDelta' in comparison ? ` · ${comparison.signedDelta}` : ''}
        </Text>
        </>
    });
    }

  return (
    <SafeAreaView
      className={className.container}>

      {!transactionsHydrated 
      // Loading screen to prevent flickering on app launch
        ? <Text className={className.text.subheading}>Loading...</Text>
        // Main start screen
        : (<>
        <CustomHeader
          headingSize="heading1"
          name={transactions.length === 0 ? "Welcome to the monoso app! " : "Welcome"}
          leading={<HeaderIconButton label="Account" icon="person.crop.circle" onPress={() => router.push('/account')} />}
        />

        {transactions.length === 0 && (<>
          <View className="p-4">      
            <Text className={`${className.text.paragraph} text-base mb-3`}>
              With monoso you can track your expenses by
            </Text>

            <View className="ml-2 mb-4">
              <Text className={`${className.text.paragraph} mb-1`}>
                {'\u2022'} grouping your transactions into customizable categories
              </Text>
              <Text className={`${className.text.paragraph} mb-1`}>
                {'\u2022'} comparing your expenses across different customizable time periods
              </Text>
                <Text className={`${className.text.paragraph} mb-1`}>
                {'\u2022'} marking transactions as &quot;irregular&quot; (e.g. yearly bills)
              </Text>
            </View>

            <Text className={`${className.text.paragraph} font-semibold mt-2`}>
              Start by adding or importing transactions!
            </Text>
          </View>
        </>)}

        <CardMasonry data = {CARDS}/>

        {transactions.length === 0 && (<>
          <Text className={className.text.paragraph}>Disclaimer: </Text>
          <Text className={className.text.paragraph}>This app was developed as a learning project and with personal requirements in mind. No guarantees on functionality.</Text>
        </>)}

        <TransactionInputDialog
          visible={addTransactionDialogVisible}
          onCancel={() => setAddTransactionDialogVisible(false)}
          onSubmit={() => setAddTransactionDialogVisible(false)}
        />

        {transactions.length === 0 && (
          <CsvUploadModal
                  visible={importTransactionsDialogVisible}
                  onCancel={() => {
                    setImportTransactionsDialogVisible(false);
                  }}
                  onImport={() => {
                    setImportTransactionsDialogVisible(false);
                  }}
                />
        )}
        </>
      )}
    </SafeAreaView>
  );
}
