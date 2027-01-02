import { className } from "@/constants/classNames";
import { useCategories } from "@/context/category-context";
import { useTransactions } from "@/context/transaction-context";
import { Transaction } from "@/types/models";
import { FlashList, FlashListProps } from "@shopify/flash-list";
import { View } from "react-native";
import RenderItemTransactionContent from "../elements/render-item-transaction-content";


interface RecentTransactionsListProps extends Omit<FlashListProps<Transaction>,'data' | 'renderItem' | 'keyExtractor'> {
    numberOfTransactions?: number;
    compact?: boolean;
}

export default function RecentTransactionsList({numberOfTransactions=3, compact, ...props} : RecentTransactionsListProps) {
    const { categories } = useCategories(); 
    const {transactions} = useTransactions();

    const renderItem = ({ item } : { item: Transaction }) => {
        return (
        <View
            className={className.item}
        >
            <RenderItemTransactionContent
                compact={compact}
                name={item.name}
                amount={parseFloat(item.amount)}
                currency={item.currency}
                category={categories.find(category => category.id === item.category_id)}
            />
        </View>
    )};


    const data = [...transactions]
        .sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0,numberOfTransactions);

    return(
        <FlashList
            data={data}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            className={`rounded-2xl`}
            {...props}
        />
    );
}
