import { className } from '@/constants/classNames';
import { numberToFixedLocaleString } from '@/functions/handling';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Text, useWindowDimensions, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';
import Svg, { Line } from 'react-native-svg';

const averageDash = [6, 4];

interface CustomLineChartProps {
  chartData: {
    x: string;
    y1: number;
    y2?: number;
  }[];
  yAxisLabelSymbol?: string;
  onPointerActiveChange?: (active: boolean) => void;
}

export const CustomLineChart = ({
  chartData,
  yAxisLabelSymbol,
  onPointerActiveChange,
}: CustomLineChartProps) => {
  const { width: screenWidth } = useWindowDimensions();
  const theme = useAppTheme();
  const chartWidth = Math.max(220, screenWidth - 96);
  const hasAverage = chartData.some(point => point.y2 !== undefined);
  const initialSpacing = 12;
  const endSpacing = 12;
  const yAxisLabelWidth = 48;
  const availableLineWidth = chartWidth - yAxisLabelWidth - initialSpacing - endSpacing;
  const chartSpacing = Math.max(28, availableLineWidth / Math.max(chartData.length - 1, 1));
  const data = chartData.map((point, index) => ({
    value: point.y1,
    ...(chartData.length > 1 ? { x: index } : {}),
    label: point.x,
    dataPointColor: theme.content.accent,
  }));
  const data2 = hasAverage
    ? chartData.map((point, index) => ({
        value: point.y2 ?? 0,
        ...(chartData.length > 1 ? { x: index } : {}),
        label: point.x,
        dataPointColor: theme.average,
      }))
    : undefined;

  if (!chartData.length) return null;

  const currencySuffix = yAxisLabelSymbol ? ` ${yAxisLabelSymbol}` : '';
  return (
    <View className="w-full items-center">
      <View className="w-full" style={{ height: 320 }}>
        <LineChart
          data={data}
          data2={data2}
          width={chartWidth}
          height={250}
          color={theme.content.accent}
          color2={theme.average}
          thickness={3}
          thickness2={3}
          strokeDashArray2={averageDash}
          curved={false}
          initialSpacing={initialSpacing}
          spacing={chartSpacing}
          xScale={chartSpacing}
          endSpacing={endSpacing}
          scrollToEnd
          hideDataPoints
          xAxisLabelsHeight={14}
          xAxisLabelTextStyle={{
            width: 92,
            color: theme.content.secondary,
            fontSize: 10,
            textAlign: 'center',
            transform: [{ rotate: '40deg' }],
          }}
          xAxisColor={theme.outline.control}
          yAxisColor={theme.outline.control}
          yAxisTextStyle={{ color: theme.content.secondary, fontSize: 10 }}
          yAxisLabelSuffix={currencySuffix}
          yAxisLabelWidth={yAxisLabelWidth}
          noOfSections={4}
          rulesType="dash"
          rulesColor={theme.outline.default}
          rulesThickness={1}
          pointerConfig={{
            activatePointersOnLongPress: true,
            activatePointersDelay: 300,
            persistPointer: false,
            resetPointerIndexOnRelease: true,
            pointerVanishDelay: 0,
            radius: 5,
            pointer1Color: theme.content.accent,
            pointer2Color: theme.average,
            pointerComponent: (point: { dataPointColor?: string }) => (
              <View className="h-2.5 w-2.5 rounded-full border" style={{
                backgroundColor: point.dataPointColor ?? theme.content.accent,
                borderColor: theme.surface.elevated,
              }} />
            ),
            showPointerStrip: true,
            pointerStripColor: theme.outline.control,
            pointerStripWidth: 1,
            pointerLabelWidth: 152,
            pointerLabelHeight: 60,
            autoAdjustPointerLabelPosition: true,
            onResponderMove: () => onPointerActiveChange?.(true),
            onResponderEnd: () => onPointerActiveChange?.(false),
            onTouchEnd: () => onPointerActiveChange?.(false),
            pointerLabelComponent: (_items: unknown, _secondary: unknown, index: number) => {
              const point = chartData[index];
              if (!point) return null;
              // A single label keeps both values readable when the pointers overlap.
              return (
                <View className={`rounded-lg border px-2 py-1 ${className.surface.raised} ${className.outline.control}`}>
                  <Text className={className.text.footnote}>{point.x}</Text>
                  <Text className={className.text.note}>Actual: {numberToFixedLocaleString(point.y1)}{currencySuffix}</Text>
                  {point.y2 !== undefined && <Text className={className.text.note}>
                    Average: {numberToFixedLocaleString(point.y2)}{currencySuffix}
                  </Text>}
                </View>
              );
            },
          }}
          isAnimated={false}
        />
      </View>
      <View className="mt-2 flex-row justify-center gap-6">
        <SeriesSample label="Actual" color={theme.content.accent} />
        {hasAverage && <SeriesSample label="Average" color={theme.average} dash={averageDash} />}
      </View>
    </View>
  );
};

function SeriesSample({ label, color, dash }: { label: string; color: string; dash?: number[] }) {
  return (
    <View className="flex-row items-center gap-2">
      <Svg width={24} height={8}>
        <Line x1={0} x2={24} y1={4} y2={4} stroke={color} strokeWidth={3} strokeDasharray={dash} />
      </Svg>
      <Text className={className.text.note}>{label}</Text>
    </View>
  );
}
