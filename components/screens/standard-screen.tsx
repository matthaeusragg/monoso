import CustomHeader from '@/components/elements/custom-header';
import { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type StandardScreenProps = {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  headingSize?: 'heading1' | 'heading2';
  headerActions?: ReactNode;
  children: ReactNode;
};

/** A standard non-tab screen with a fixed header and a flexible content area. */
export default function StandardScreen({
  title,
  subtitle,
  leading,
  headingSize,
  headerActions,
  children,
}: StandardScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      className="flex-1 px-4 bg-light-surface-main dark:bg-dark-surface-main"
      style={{ paddingTop: insets.top + 16 }}
    >
      <CustomHeader name={title} subtitle={subtitle} leading={leading} headingSize={headingSize}>
        {headerActions}
      </CustomHeader>
      <View className="flex-1">{children}</View>
    </View>
  );
}
