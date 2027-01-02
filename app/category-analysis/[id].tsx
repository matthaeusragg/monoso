import WrappedTransactionSectionList from "@/components/containers/wrapped-transaction-section-list";
import RenderItemTransactionContent from "@/components/elements/render-item-transaction-content";
import { PeriodValueLineChartGroup } from "@/components/groups/period-value-line-chart-group";
import { getPeriodDates, PeriodNavigator } from "@/components/navigation/period-navigator";
import { className } from "@/constants/classNames";
import { useAnalytics } from "@/context/analytics-context";
import { useCategories } from "@/context/category-context";
import { useSettings } from "@/context/settings-context";
import { useTransactions } from "@/context/transaction-context";
import { categoryValue, getIrregularTransactions } from "@/functions/analytics";
import { AnalyticsPeriod, Transaction } from "@/types/models";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import TouchableOpacity from "@/components/elements/themed-touchable-opacity";
import { twMerge } from "tailwind-merge";

import StandardScreen from "@/components/screens/standard-screen";
import { HeaderIconButton } from "@/components/navigation/header-icon-button";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function CategoryAnalysisScreen() {
    const [chartPointerActive, setChartPointerActive] = useState(false);
    // this page supports thisCategoryId === "uncategorized" as a special case, taking all transactions that are not equal to any category
    const { id : thisCategoryId } = useLocalSearchParams<{ id: string }>();
    const {periods, periodsIndex} = useAnalytics();
    const { start, end } = getPeriodDates(periods, periodsIndex);
    const {transactions} = useTransactions();
    const {settings} = useSettings();
    const {categories} = useCategories();
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const analyticsPeriods : AnalyticsPeriod[] = [];
    for(let i=1;i<periods.length;i++) {
        const {start: start_i, end: end_i} = getPeriodDates(periods, i);
        analyticsPeriods.push({
            label: start_i?.toLocaleDateString("en-US", {month:"short", day: "numeric"}) + " - "+end_i?.toLocaleDateString("en-US", {month:"short", day: "numeric"}),
            startTime: start_i,
            endTime: end_i,
            amount: Math.abs(categoryValue({
                transactions, 
                categoryId: thisCategoryId, 
                starttime: start_i?.getTime(), 
                endtime: end_i?.getTime(), 
                type: settings.analyseIncomeInstead? "income" : "expenses", 
                considerSpread: settings.spreadIrregularTransactions, 
                categoryIdList: thisCategoryId === "uncategorized" ? categories.map((c) => c.id) : []
            }))
        });
    }

    // regularTransactions only excludes spread transactions if settings.spreadIrregularTransactions is set to true
    const regularTransactions = useMemo(() => { 
        return(transactions
            .filter((tx) => {
                const timestamptime = new Date(tx.timestamp).getTime();
                let txvalue = parseFloat(tx.analysis_amount ?? tx.amount);
                return(
                    (thisCategoryId ==="uncategorized" 
                    // if "uncategorized", exclude all categories
                    ? !tx.category_id || !categories.map((c) => c.id).includes(tx.category_id)
                    // else matches category
                    : tx.category_id === thisCategoryId)
                    // timestamp within period
                    && (!start || timestamptime >= start.getTime())
                    && (!end || timestamptime < end.getTime())
                    // only include expenses or income
                    && txvalue && !(settings.analyseIncomeInstead ? txvalue < 0 : txvalue > 0)
                    // exclude irregular transactions if applicable
                    && (!settings.spreadIrregularTransactions || tx.handling_type !== "spread")
                )
            })
            .map((tx) => ({
                transaction: tx, 
                override_amount: (tx.analysis_amount != null) ? parseFloat(tx.analysis_amount) : undefined
            }))
        )}, [transactions, settings, start, end, categories, thisCategoryId]);
    
    const irregularTransactions = useMemo(() => {
        return( 
            settings.spreadIrregularTransactions
            ? getIrregularTransactions({
                transactions, 
                starttime: start?.getTime(), 
                endtime: end?.getTime(), 
                type: settings.analyseIncomeInstead ? "income" : "expenses", 
                categoryId: thisCategoryId, 
                categoryIdList: thisCategoryId === "uncategorized" ? categories.map((c) => c.id) : []
            })
            : []
    )}, [transactions, settings, start, end, thisCategoryId, categories]);

    const renderIrregularTransactionItem = ({ item, index }: { item: {transaction : Transaction, this_period_amount: number}, index: number }) => {
        const isFirst = index === 0;
        const isLast = index === irregularTransactions.length - 1;
        return (
        <TouchableOpacity
            className={`${isFirst ? "rounded-t-2xl" : ""} ${isLast ? "rounded-b-2xl" : ""} ${className.item} ${className.surface.press}`}
            accessibilityRole="button"
            onPress={() => router.push(`/transaction/${item.transaction.id}`)}
        >
            <RenderItemTransactionContent
                name={item.transaction.name}
                amount={item.this_period_amount}
                currency={item.transaction.currency}
                category={categories.find(category => category.id === item.transaction.category_id)}
            />
        </TouchableOpacity>)
    };

    const categoryDescriptionInHeaders = thisCategoryId === "uncategorized" 
                        ? `not assigned to any category`
                        : `in "${categories.find(c => c.id === thisCategoryId)?.name ?? "category"}"`;

    return (
        <>
        <Stack.Screen options={{title: `${thisCategoryId === "uncategorized" ? "Other categories" : categories.find(c => c.id === thisCategoryId)?.name ?? "Category"}`, headerShown: false}}/>
        <StandardScreen headingSize="heading2" title={thisCategoryId === "uncategorized" ? "Other categories" : categories.find(c => c.id === thisCategoryId)?.name ?? "Category"} leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
        { analyticsPeriods.every((analyticsPeriod) => analyticsPeriod.amount === 0) ? 
        // escape screen if user removes all transactions from category and the screen is still open
        (
            <Text className={twMerge(className.text.subheading, "text-center p-5")}>
                No {settings.analyseIncomeInstead ? "incoming transactions" : "expenses"} {categoryDescriptionInHeaders} and included in the analysis found.
            </Text>
        ) : 
        // intended screen
        (
        <View className="flex-1">
            <WrappedTransactionSectionList
                flexibleTransactions={regularTransactions}
                onPress={(transaction) => router.push(`/transaction/${transaction.id}`)}
                headers={[
                    { component: <PeriodValueLineChartGroup
                        data={analyticsPeriods}
                        periods={periods}
                        initialPeriodsToShow={6}
                        onPointerActiveChange={setChartPointerActive}
                    />, sticky: false},
                    { component: 
                    <>
                        <PeriodNavigator/>
                        {regularTransactions.length === 0 && irregularTransactions.length === 0 && (
                            <Text className={twMerge(className.text.subheading, "pt-3")}>
                                No transactions {categoryDescriptionInHeaders} in the selected period.
                            </Text>
                        )}
                    </>, sticky: false},
                    { component: regularTransactions.length > 0 && (
                    <Text className={twMerge(className.text.subheading, "pt-3")}>
                        {`${settings.spreadIrregularTransactions ? "Regular" : "All"} transactions ${categoryDescriptionInHeaders} and in the selected period`}
                    </Text>
                    ), sticky: false }
                ]}
                flatListConfig={{
                    header: irregularTransactions.length > 0 && (
                    <Text className={twMerge(className.text.subheading, regularTransactions.length > 0 ? "pt-7" : "pt-3", "pb-3")}>
                        {`Irregular transactions ${categoryDescriptionInHeaders} and their contribution to this period`}
                    </Text>),
                    data: irregularTransactions,
                    keyExtractor: (item : { transaction: Transaction; this_period_amount: number; }) => item.transaction.id,
                    renderItem: renderIrregularTransactionItem
                }}
                scrollEnabled={!chartPointerActive}
                contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}
            />
            </View>
        )}
        </StandardScreen>
        </>
        );
}
