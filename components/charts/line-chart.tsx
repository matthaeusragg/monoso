import colors from '@/constants/nativewindColors';
import { numberToFixedLocaleString } from '@/functions/handling';
import { Text, useColorScheme, useWindowDimensions, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

interface CustomLineChartProps {
  chartData: {
    x: string;
    y1: number;
    y2?: number;
  }[];
  color1: string;
  color2?: string;
  yAxisLabelSymbol?: string;
  onPointerActiveChange?: (active: boolean) => void;
}

export const CustomLineChart = ({
  chartData,
  color1,
  color2,
  yAxisLabelSymbol,
  onPointerActiveChange,
}: CustomLineChartProps) => {
  const { width: screenWidth } = useWindowDimensions();
  const colorSchemeKey = useColorScheme() === 'dark' ? 'dark' : 'light';
  const chartWidth = Math.max(240, screenWidth - 96);
  const hasSecondLine = chartData.some(point => point.y2 !== undefined);
  const secondLineColor = color2 ?? '#DC2626';
  const initialSpacing = 12;
  const endSpacing = 12;
  const yAxisLabelWidth = 48;
  const availableLineWidth = chartWidth - yAxisLabelWidth - initialSpacing - endSpacing;
  const chartSpacing = Math.max(28, availableLineWidth / Math.max(chartData.length - 1, 1));
  const chartContainerHeight = 320;
  const xAxisLabelAreaHeight = 14;
  const data = chartData.map((point, index) => ({
    value: point.y1,
    ...(chartData.length > 1 ? { x: index } : {}),
    label: point.x,
    dataPointColor: color1,
    focusedDataPointColor: color1,
  }));
  const data2 = hasSecondLine
    ? chartData.map((point, index) => ({
        value: point.y2 ?? 0,
        ...(chartData.length > 1 ? { x: index } : {}),
        label: point.x,
        dataPointColor: secondLineColor,
        focusedDataPointColor: secondLineColor,
      }))
    : undefined;

  if (!chartData.length) return null;

  // Keep the fill static while the chart is being initialized. AnimatedPath
  // can call Skia path interpolation APIs that are not available in every
  // native development build.
  if (!font || !chartData || chartData.length === 0) {
    return <Text>Loading chart...</Text>;
  }

  return (
    <View style={{ width: '100%', height: chartContainerHeight }}>
      <LineChart
        data={data}
        data2={data2}
        width={chartWidth}
        height={250}
        areaChart1
        color={color1}
        color2={secondLineColor}
        thickness={3}
        thickness2={2}
        startFillColor={color1}
        endFillColor={color1}
        startOpacity={0.35}
        endOpacity={0.02}
        startFillColor2={secondLineColor}
        endFillColor2={secondLineColor}
        startOpacity2={0}
        endOpacity2={0}
        curved={false}
        initialSpacing={initialSpacing}
        spacing={chartSpacing}
        xScale={chartSpacing}
        endSpacing={endSpacing}
        scrollToEnd
        hideDataPoints
        xAxisLabelsHeight={xAxisLabelAreaHeight}
        xAxisLabelTextStyle={{
          width: 92,
          color: colors[colorSchemeKey].content.secondary,
          fontSize: 10,
          textAlign: 'center',
          transform: [{ rotate: '40deg' }],
        }}
        xAxisColor={colors[colorSchemeKey].content.tertiary}
        yAxisColor={colors[colorSchemeKey].content.tertiary}
        yAxisTextStyle={{ color: colors[colorSchemeKey].content.secondary, fontSize: 10 }}
        yAxisLabelSuffix={yAxisLabelSymbol ? ` ${yAxisLabelSymbol}` : undefined}
        yAxisLabelWidth={yAxisLabelWidth}
        noOfSections={4}
        rulesType="dash"
        rulesColor={colors[colorSchemeKey].content.tertiary}
        rulesThickness={1}
        pointerConfig={{
          activatePointersOnLongPress: true,
          activatePointersDelay: 300,
          persistPointer: false,
          resetPointerIndexOnRelease: true,
          pointerVanishDelay: 0,
          pointerRadius: 4,
          pointer1Color: color1,
          pointer2Color: secondLineColor,
          showPointerStrip: true,
          pointerStripColor: colors[colorSchemeKey].content.accent,
          pointerStripWidth: 1,
          onResponderMove: () => onPointerActiveChange?.(true),
          onResponderEnd: () => onPointerActiveChange?.(false),
          onTouchEnd: () => onPointerActiveChange?.(false),
          pointerComponent: (item: { value?: number; dataPointColor?: string }) => (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                transform: [{ translateY: -4 }],
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: item.dataPointColor ?? color1,
                  borderWidth: 1,
                  borderColor: colors[colorSchemeKey].surface.elevated,
                }}
              />
              {item.value !== undefined && (
                <Text
                  numberOfLines={1}
                  style={{
                    marginLeft: 5,
                    paddingHorizontal: 5,
                    paddingVertical: 2,
                    overflow: 'hidden',
                    borderRadius: 5,
                    backgroundColor: colors[colorSchemeKey].surface.elevated,
                    color: item.dataPointColor ?? color1,
                    fontSize: 11,
                    fontWeight: '600',
                  }}
                >
                  {numberToFixedLocaleString(item.value)}{yAxisLabelSymbol ? ` ${yAxisLabelSymbol}` : ''}
                </Text>
              )}
            </View>
          ),
        }}
        isAnimated={false}
      />
    </View>
  );
};
