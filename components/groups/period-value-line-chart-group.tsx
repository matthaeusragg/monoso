import { className } from '@/constants/classNames';
import { getPeriodsIndexClosestTo } from '@/context/analytics-context';
import { AnalyticsPeriod } from '@/types/models';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { twMerge } from 'tailwind-merge';
import { CustomLineChart } from '../charts/line-chart';
import StyledPicker from '../elements/styled-picker';

interface PeriodValueLineChartGroupProps {
  data: AnalyticsPeriod[];
  periods: Date[];
  initialPeriodsToShow?: number;
  onPointerActiveChange?: (active: boolean) => void;
}

/**
 * 
 * @param data An analyticsPeriod array mainly used for creating the chart. It is required that data[i].starttime corresponds to periods[i] and data[i].endtime corresponds to periods[i+1];
 * @param periods The original periods array 
 * @returns 
 */
export const PeriodValueLineChartGroup: React.FC<PeriodValueLineChartGroupProps> = ({
  data,
  periods,
  initialPeriodsToShow = 6,
  onPointerActiveChange,
}) => {
  // Picker state
  const [pickerValue, setPickerValue] = useState<string>(`previous-${initialPeriodsToShow}`);
  // Find index of current period
  const currentIdx = getPeriodsIndexClosestTo(periods, new Date()); 
  // Compute available period options
  const periodOptions = useMemo(() => {
    const options = [{ label: 'all', value: 'all' }];
    for (let i = 2; i <= currentIdx; i++) {
      options.push({ label: `previous ${i}`, value: `previous-${i}` });
    }
    return options;
  }, [currentIdx]);


  const chartData = useMemo(() => {
    let slicedData: AnalyticsPeriod[] = [];
    if (pickerValue === 'all') {
      slicedData = data;
    } else if (pickerValue.startsWith('previous-')) {
      const num = parseInt(pickerValue.replace('previous-', ''));
      // Slice num periods prior to and including current period
      slicedData = data.slice(Math.max(0, currentIdx - num), currentIdx); // analyticsPeriods is 1 period behind periods
    }
    const total = slicedData.reduce((sum, item) => sum + item.amount, 0);
    const average = slicedData.length > 0 ? total / slicedData.length : 0;
    return slicedData.map((item) => ({
      x: item.label,
      y1: item.amount,
      y2: average,
    }));
  }, [data, pickerValue, currentIdx]);

  if (chartData.length <= 1) {
    return (
      <View className="p-4 mb-3 bg-light-surface-elevated dark:bg-dark-surface-elevated rounded-xl items-center justify-center">
        <Text className="text-light-content-secondary dark:text-dark-content-secondary text-center">
          More period data is needed to show a chart.
        </Text>
      </View>
    );
  }

  return (
    <View className="p-4 bg-light-surface-elevated dark:bg-dark-surface-elevated rounded-xl">
      {/* Number of periods Picker */}
      <View className="flex-row items-center mb-4 gap-x-2">
        <Text className={twMerge(className.text.paragraph, "text-lg")}>Show </Text>
        <View className="min-w-0 flex-1">
          {/* Use custom StyledPicker */}
          <StyledPicker
            accessibilityLabel="Periods to show"
            selectedValue={pickerValue}
            onValueChange={value => { if (typeof value === "string") setPickerValue(value); }}
          >
            {periodOptions.map(opt => (
              <StyledPicker.Item key={opt.value} label={opt.label} value={opt.value} />
            ))}
          </StyledPicker>
        </View>
        <Text className={twMerge(className.text.paragraph, "text-lg")}> periods</Text>
      </View>

      <View className="items-center pt-4">
        <CustomLineChart
          chartData={chartData}
          yAxisLabelSymbol="€"
          onPointerActiveChange={onPointerActiveChange}
        />
      </View>
    </View>
  );
};
