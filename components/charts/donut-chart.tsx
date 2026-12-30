import { className } from '@/constants/classNames';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSettings } from '@/context/settings-context';
import { AnalyticsCategory } from '@/types/models';
import { useRouter } from 'expo-router';
import React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { PieChart } from 'react-native-gifted-charts';
import { twMerge } from 'tailwind-merge';

import { numberToFixedLocaleString } from '@/functions/handling';

interface DonutChartProps {
  data: AnalyticsCategory[];
  centerLabel?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({ 
  data, 
  centerLabel 
}) => {
  const router = useRouter();
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const radius = Math.min(120, Math.max(72, (width - 72) / 2));

  const { settings } = useSettings();

  const handleSlicePress = (item: AnalyticsCategory) => {
    if (item.id) {
      router.push(`/category-analysis/${item.id}`);
    }
  };

  // Transform data to include press handlers
  const chartData = data.map((item) => ({
    ...item,
    onPress: () => handleSlicePress(item),
  }));

  // Calculate total for center label
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <View className={`${className.card} w-full items-center justify-center p-4`}>
      <PieChart
        data={chartData}
        donut
        radius={radius}
        innerRadius={radius * 0.58}
        innerCircleColor={theme.surface.elevated}
        centerLabelComponent={() => (
          <View className="items-center justify-center">
            <Text className={className.text.heading2}>
              {centerLabel || `${settings.defaultCurrency} ${numberToFixedLocaleString(total)}`}
            </Text>
            <Text className={className.text.note}>Total</Text>
          </View>
        )}
        strokeWidth={2}
        strokeColor={theme.surface.elevated}
      />

      {/* Legend */}
      <View className="mt-6 w-full px-4">
        {data.map(item => (
          <TouchableOpacity
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.name || item.label}, ${settings.defaultCurrency} ${numberToFixedLocaleString(item.value)}, ${((item.value / total) * 100).toFixed(1)}%`}
            onPress={() => handleSlicePress(item)}
            className={`flex-row flex-wrap items-center justify-between gap-2 py-3 border-b ${className.outline.divider} ${className.surface.press}`}
          >
            <View className="flex-row items-center flex-1">
              <View
                className="mr-2 h-5 w-5 rounded-full border-2 border-light-surface-elevated dark:border-dark-surface-elevated"
                style={{ backgroundColor: item.color }}
              />
              <Text className={twMerge(className.text.paragraph, "font-medium")}>
                {item.name || item.label}
              </Text>
            </View>
            <View className="flex-row items-center">
              <Text className={twMerge(className.text.paragraph, "font-semibold mr-2")}>
                {settings.defaultCurrency} {numberToFixedLocaleString(item.value)}
              </Text>
              <Text className={className.text.note}>
                ({((item.value / total) * 100).toFixed(1)}%)
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
      <Text className={`${className.text.footnote} mt-3 w-full px-4`}>
        Note: Categories whose value is zero are not displayed
      </Text>
    </View>
  );
};
