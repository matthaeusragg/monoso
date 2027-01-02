import { className } from '@/constants/classNames';
import { useAppTheme } from '@/hooks/use-app-theme';
import { IconSymbol } from '@/components/ui/icon-symbol';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';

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
  const themeColors = useAppTheme();
  return <IconSymbol size={18} color={themeColors.content.secondary}
    name={expanded === undefined ? 'chevron.right' : expanded ? 'chevron.up' : 'chevron.down'} />;
}

export const balanceTone = (amount: number | bigint) => amount < 0
  ? className.text.outflow
  : amount > 0 ? className.text.receivable : rowDetailText;

export const rowDetailText = 'text-sm text-light-content-secondary dark:text-dark-content-secondary';

export function RowBalance({ label, value, amount }: { label: string; value?: string; amount?: number | bigint }) {
  const tone = amount ? balanceTone(amount) : 'text-light-content-secondary dark:text-dark-content-secondary';
  return <View className="shrink-0 items-end">
    <Text className={`text-xs ${tone}`}>{label}</Text>
    {value && <Text className={`text-lg font-semibold ${tone}`}>{value}</Text>}
  </View>;
}
