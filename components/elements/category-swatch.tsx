import { categoryDisplayColor } from '@/constants/categoryColors';
import { useThemeScheme } from '@/hooks/use-app-theme';
import { View } from 'react-native';

export default function CategorySwatch({ color }: { color?: string | null }) {
  const scheme = useThemeScheme();
  return <View
    className="mr-2 h-5 w-5 shrink-0 rounded-full border-2 border-light-surface-elevated dark:border-dark-surface-elevated"
    style={{ backgroundColor: categoryDisplayColor(color, scheme) }}
  />;
}
