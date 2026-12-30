import { className } from '@/constants/classNames';
import { numberToFixedLocaleString } from '@/functions/handling';
import { Category } from '@/types/models';
import { Text, View } from 'react-native';
import CategorySwatch from './category-swatch';

export default function RenderItemTransactionContent({ name, amount, currency, category, compact }: {
  name: string;
  amount: number;
  currency?: string;
  category?: Category;
  compact?: boolean;
}) {
  const value = <Text className={`${compact ? 'self-end' : 'ml-2'} ${compact ? className.text.note : className.text.item}`}>
    {amount > 0 ? '+' : ''}{numberToFixedLocaleString(amount)}{currency ? ` ${currency}` : ''}
  </Text>;

  return (
    <View className="w-full flex-row items-center">
      <CategorySwatch color={category?.color} />
      <View className="min-w-0 flex-1">
        <Text className={compact ? className.text.subheading2 : className.text.item} numberOfLines={1}>{name}</Text>
        <Text className={className.text.footnote} numberOfLines={1}>{category?.name ?? 'Uncategorized'}</Text>
        {compact && value}
      </View>
      {!compact && value}
    </View>
  );
}
