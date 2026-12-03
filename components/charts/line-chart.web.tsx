import React from 'react';
import { Text, View } from 'react-native';

interface CustomLineChartProps {
  chartData: {
    x: string;
    y1: number;
    y2?: number;
  }[];
  color1: string;
  color2?: string;
  yAxisLabelSymbol?: string;
}

/**
 * The native chart uses Skia through Victory Native. Avoid loading those
 * packages in Expo Router's web SSR bundle to prevent development heap growth.
 */
export const CustomLineChart = ({ chartData }: CustomLineChartProps) => {
  if (!chartData?.length) {
    return <Text>Loading chart...</Text>;
  }

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="Line chart unavailable on web"
      style={{ width: '100%', height: 300, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text>Line chart unavailable on web.</Text>
    </View>
  );
};
