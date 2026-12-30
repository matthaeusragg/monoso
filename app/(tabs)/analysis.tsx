import { DonutChart } from '@/components/charts/donut-chart';
import CustomHeader from '@/components/elements/custom-header';
import SettingsDialog from '@/components/input-dialogs/settings-dialog';
import { getPeriodDates, PeriodNavigator } from '@/components/navigation/period-navigator';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import { categoryDisplayColor } from '@/constants/categoryColors';
import { useAnalytics } from '@/context/analytics-context';
import { useCategories } from '@/context/category-context';
import { useSettings } from '@/context/settings-context';
import { useTransactions } from '@/context/transaction-context';
import { categoryValue } from '@/functions/analytics';
import { useThemeScheme } from '@/hooks/use-app-theme';
import { AnalyticsCategory } from '@/types/models';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { SafeAreaView } from 'react-native-safe-area-context';
import { twMerge } from 'tailwind-merge';
import { useRouter } from 'expo-router';
import RecentTransactionsList from '@/components/containers/recent-transactions-list';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';

export default function AnalysisTab () {
  const scheme = useThemeScheme();
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [optionsMenuVisible, setOptionsMenuVisible] = useState(false);
  const {settings} = useSettings();
  const {periods, periodsIndex} = useAnalytics();
  const {categories} = useCategories();
  const {transactions} = useTransactions();
  const router = useRouter();
  const {start, end} = getPeriodDates(periods, periodsIndex);

  const analyticsCategories : AnalyticsCategory[] = [
    // categories
    ...categories.map((c) => ({
      ...c,
      value: Math.abs(categoryValue({
        transactions, 
        categoryId: c.id, 
        starttime: start?.getTime(), 
        endtime: end?.getTime(), 
        type: settings.analyseIncomeInstead? "income" : "expenses", 
        considerSpread: settings.spreadIrregularTransactions
      })),
      color: categoryDisplayColor(c.color, scheme)
    })),
    // uncategorized entry
    {
      value: Math.abs(categoryValue({
        transactions, 
        categoryId: "uncategorized", 
        starttime: start?.getTime(), 
        endtime: end?.getTime(), 
        type: settings.analyseIncomeInstead? "income" : "expenses", 
        considerSpread: settings.spreadIrregularTransactions, 
        categoryIdList: categories.map((c) => c.id) 
      })),
      id: "uncategorized",
      name: "Uncategorized",
      color: categoryDisplayColor(undefined, scheme)
    }
  ].filter((ac) => ac.value !== 0);

  return (
    <SafeAreaView className={className.container}> 
    {/* manual extra padding for tabbar */}
      <CustomHeader
        headingSize="heading1"
        name="Analysis"
        leading={<HeaderIconButton label="Account" icon="person.crop.circle" onPress={() => router.push('/account')} />}
      >
        <TouchableOpacity className={className.button.secondary}
          accessibilityRole="button"
          accessibilityLabel="Analysis options"
          onPress = {() => setOptionsMenuVisible(true)}>
          <IconSymbol size={28} name="ellipsis" />
        </TouchableOpacity>
      </CustomHeader>

      {
        transactions.length > 0 
        ? (
          <>
          <PeriodNavigator/>

          <ScrollView className="flex-1" contentContainerClassName="pb-4">
          { 
            analyticsCategories.length > 0 
            ? (<DonutChart data={analyticsCategories} />)
            : (<Text className={twMerge(className.text.subheading, "text-center p-5")}>
              There are no recorded {settings.analyseIncomeInstead ? "incoming transactions" : "expenses"} included in the analysis in this period. 
            </Text>)
          }
          <TouchableOpacity
            className={`${className.card} w-full mt-4 p-4 ${className.surface.press}`}
            accessibilityRole="button"
            accessibilityLabel="Open all transactions"
            onPress={() => router.push('/transactions')}
          >
            <Text className={twMerge(className.text.subheading, 'mb-3')}>Transactions</Text>
            <RecentTransactionsList numberOfTransactions={3} scrollEnabled={false} />
          </TouchableOpacity>
          </ScrollView>
          </>
        )
        : (
          <>
          <Text className={className.text.paragraph}>
            Before analysing, add a transaction first via the Transactions screen.
          </Text>
          </>
        )
      }

      {settingsModalVisible && <SettingsDialog visible
            title="Settings"
            onCancel = {() => setSettingsModalVisible(false)}
            onSubmit = {() => setSettingsModalVisible(false)}
            />}
      <Modal
        visible={optionsMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setOptionsMenuVisible(false)}
      >
        <View className="flex-1 bg-light-surface-transparent dark:bg-dark-surface-transparent items-end px-4 pt-24">
          <Pressable className="absolute inset-0" accessibilityLabel="Close analysis options" onPress={() => setOptionsMenuVisible(false)} />
          <View className={`min-w-[220px] rounded-xl ${className.surface.raised} p-2 shadow-lg ${className.surface.shadow}`}>
            <TouchableOpacity
              accessibilityRole="button"
              className={`rounded-lg px-4 py-3 ${className.surface.press}`}
              onPress={() => {
                setOptionsMenuVisible(false);
                router.push('/categories');
              }}
            >
              <Text className={className.text.paragraph}>Customise categories</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              className={`rounded-lg px-4 py-3 ${className.surface.press}`}
              onPress={() => {
                setOptionsMenuVisible(false);
                setSettingsModalVisible(true);
              }}
            >
              <Text className={className.text.paragraph}>Analysis settings</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};
