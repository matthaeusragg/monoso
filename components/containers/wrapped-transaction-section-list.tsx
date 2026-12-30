import { className } from "@/constants/classNames";
import { useCategories } from "@/context/category-context";
import { Transaction } from "@/types/models";
import React, { useMemo } from "react";
import { Text } from "react-native";
import TouchableOpacity from "@/components/elements/themed-touchable-opacity";
import RenderItemTransactionContent from "../elements/render-item-transaction-content";
import WrappedUnifiedList, { WrappedUnifiedListProps } from "./wrapped-unified-list";


interface WrappedTransactionSectionListProps extends Omit<WrappedUnifiedListProps,"sectionListConfig"> {
    flexibleTransactions: { transaction: Transaction, override_amount?: number }[], onPress: (transaction : Transaction) => void
}

export default function WrappedTransactionSectionList({ flexibleTransactions, onPress, ...props}: WrappedTransactionSectionListProps ) {
    const { categories } = useCategories();


    /** GROUP TRANSACTIONS BY DATE */
    const sections = useMemo(() => {
        const sorted = [...flexibleTransactions].sort(
        (a, b) => new Date(b.transaction.timestamp).getTime() - new Date(a.transaction.timestamp).getTime()
        );

        const groups: Record<string, typeof sorted> = {};

        sorted.forEach((t) => {
        const date = new Date(t.transaction.timestamp).toLocaleDateString('en-US', 
            {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
            }
        );
        // const date = new Date(t.timestamp).toISOString().split("T")[0]; // YYYY-MM-DD
        if (!groups[date]) groups[date] = [];
        groups[date].push(t);
        });

        return Object.keys(groups).map((date) => ({
        title: date,
        data: groups[date],
        }));
    }, [flexibleTransactions]);

    const renderItem = ({ item, index, section } : { item: { transaction: Transaction, override_amount?: number }, index: number, section: any }) => {
        const isFirst = index === 0;
        const isLast = index === section.data.length - 1;
        return (
        <TouchableOpacity
            className={`${isFirst ? "rounded-t-2xl" : ""} ${isLast ? "rounded-b-2xl" : ""} ${className.item} ${className.surface.press}`}
            accessibilityRole="button"
            onPress={() => onPress(item.transaction)}
        >
            <RenderItemTransactionContent
                name={item.transaction.name}
                amount={item.override_amount ?? parseFloat(item.transaction.amount)}
                currency={item.transaction.currency}
                category={categories.find(category => category.id === item.transaction.category_id)}
            />
        </TouchableOpacity>
    )};

  const renderSectionHeader = ({ section: { title } } : { section: { title : string}}) => (
      <Text className="px-4 pt-4 pb-2 text-xl font-bold text-light-content-primary dark:text-dark-content-primary">
        {title}
      </Text>
    );

  return (
    <WrappedUnifiedList
        sectionListConfig={{
          sections: sections,
          renderItem: renderItem,
          renderSectionHeader: renderSectionHeader,
          keyExtractor: (item) => item.id
        }}
        {...props}
        />
  );
}
