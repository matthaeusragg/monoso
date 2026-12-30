import { IconSymbol } from '@/components/ui/icon-symbol';
import colors from '@/constants/nativewindColors';
import type { ReactNode } from 'react';
import { Text, TouchableOpacity, useColorScheme, View } from 'react-native';

export function GroupRow({ children, onPress, compact = false }: {
  children: ReactNode; onPress?: () => void; compact?: boolean;
}) {
  const style = `gap-1 border-b border-light-outline-default dark:border-dark-outline-default ${compact ? 'py-2.5' : 'py-3.5'}`;
  return onPress
    ? <TouchableOpacity accessibilityRole="button" className={style} onPress={onPress}>
      {children}
    </TouchableOpacity>
    : <View className={style}>{children}</View>;
}

export function RowChevron({ expanded }: { expanded?: boolean }) {
  const theme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return <IconSymbol size={18} color={colors[theme].content.secondary}
    name={expanded === undefined ? 'chevron.right' : expanded ? 'chevron.up' : 'chevron.down'} />;
}

export const balanceTone = (amount: number | bigint) => amount < 0
  ? 'text-light-content-negative dark:text-red-300'
  : 'text-green-700 dark:text-green-300';

export const rowDetailText = 'text-sm text-light-content-secondary dark:text-dark-content-secondary';

export function RowBalance({ label, value, amount }: { label: string; value?: string; amount?: number | bigint }) {
  const tone = amount ? balanceTone(amount) : 'text-light-content-secondary dark:text-dark-content-secondary';
  return <View className="shrink-0 items-end">
    <Text className={`text-xs ${tone}`}>{label}</Text>
    {value && <Text className={`text-lg font-semibold ${tone}`}>{value}</Text>}
  </View>;
}
