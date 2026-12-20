import colors from '@/constants/nativewindColors';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Circle, DashPathEffect, LinearGradient, Line as SkiaLine, LineProps as SkiaLineProps, Path as SkiaPath, Skia, Text as SkiaText, matchFont, vec } from '@shopify/react-native-skia';
import React from 'react';
import { Text, View } from 'react-native';
import { SharedValue, useDerivedValue } from 'react-native-reanimated';
import {
  CartesianChart,
  Line,
  type PointsArray,
  useChartPressState,
  useChartTransformState
} from 'victory-native';

import { numberToFixedLocaleString } from '@/functions/handling';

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

export const CustomLineChart = ({
  chartData,
  color1,
  color2,
  yAxisLabelSymbol,
}: CustomLineChartProps) => {
  // font for skia texts/
  // @ts-ignore - matchFont works at runtime even if types are picky
  const font = matchFont({
    fontFamily: "Arial", // Platform.select({ ios: "Helvetica", android: "Roboto" }),
    fontSize: 12,
    fontWeight: "normal",
  });

  // Press state for interactions/tooltips
  const { state: pressState, isActive } = useChartPressState({ x: "", y: { y1: 0, y2: 0 } });
  // Pan & Zoom state for scrolling
  const { state: transformState } = useChartTransformState();

  // Use derived values to avoid triggering React renders
  const y1LabelText = useDerivedValue(() => {
    return `${numberToFixedLocaleString(pressState.y.y1.value.value)}${yAxisLabelSymbol ? ' ' + yAxisLabelSymbol : ''}`;
  });
  const y2LabelText = useDerivedValue(() => {
    return `${numberToFixedLocaleString(pressState.y.y2.value.value)}${yAxisLabelSymbol ? ' ' + yAxisLabelSymbol : ''}`;
  });
  const labelXPos = useDerivedValue(() => pressState.x.position.value + 5);
  const y1LabelYPos = useDerivedValue(() => pressState.y.y1.position.value - 5);
  const y2LabelYPos = useDerivedValue(() => pressState.y.y2.position.value - 5);
  const markerXPos = useDerivedValue(() => pressState.x.position.value);
  const y1MarkerYPos = useDerivedValue(() => pressState.y.y1.position.value);
  const y2MarkerYPos = useDerivedValue(() => pressState.y.y2.position.value);

  const colorSchemeKey = useColorScheme() === 'dark' ? 'dark' : 'light';

  // Keep the fill static while the chart is being initialized. AnimatedPath
  // can call Skia path interpolation APIs that are not available in every
  // native development build.
  if (!font || !chartData || chartData.length === 0) {
    return <Text>Loading chart...</Text>;
  }

  return (
      <View style={{ width: '100%', height: 300 }}>
        <CartesianChart
          data={chartData}
          xKey="x"
          yKeys={["y1", "y2"]}
          chartPressState={pressState}
          chartPressConfig={{
            pan: {
              activateAfterLongPress: 200,
            }
          }}
          transformState={transformState}
          transformConfig={{
            pan: {
              dimensions: "x",
            },
            pinch: {
              dimensions: "x"
            }
          }}
          viewport={{ x: [Math.max(chartData.length-10,0), chartData.length] }}
          domain={{
            x: [0, chartData.length],
            y: [0]
          }}
          xAxis={{
            font,
            lineColor: colors[colorSchemeKey].content.tertiary,
            labelRotate: -30,
            labelColor: colors[colorSchemeKey].content.secondary,
            labelOffset: 5,
            tickCount: Math.min(chartData.length,Math.max(chartData.length/2, 8)), // from some number of tickmarks onwards, only every other tick is shown
            formatXLabel: (v) => v ? `${v}` : "", // this prevents random "undefined" labels
          }}
          yAxis={[{
            font,
            lineColor: colors[colorSchemeKey].content.tertiary,
            linePathEffect: <DashPathEffect intervals={[
              5, // "on" intervals
              3 // "off" intervals
            ]}/>,
            labelColor: colors[colorSchemeKey].content.secondary,
            labelOffset: 10,
            formatYLabel: (v) => `${v === undefined ? v : numberToFixedLocaleString(v,0)}${yAxisLabelSymbol ? ' ' + yAxisLabelSymbol : ''}`,
          }]}
          padding={{bottom: 30}}
          domainPadding={{ top: 10, bottom: 1, left: 0, right: 0 }}
        >
          {({ points, chartBounds }) => {
            // bounds.value = chartBounds;
            return(
            <>
              {/* Dataset 1: Area with Gradient */}
              <StaticArea
                points={points.y1}
                y0={chartBounds.bottom}
                color={color1}
                top={chartBounds.top}
                bottom={chartBounds.bottom}
              />
              <Line
                points={points.y1}
                color={color1}
                strokeWidth={3}
                curveType="linear"
              />

              {/* Dataset 2: Optional Line */}
              {chartData[0].y2 != null // allows for null or undefined, but crucially, not for zero
              && (
                <Line
                  points={points.y2}
                  color={color2 || 'red'}
                  strokeWidth={2}
                  curveType="linear"
                />
              )}
              {isActive && (
              <>
                {/* Vertical Indicator Line */}
                <CursorLine
                  xPosition={pressState.x.position}
                  top={chartBounds.top}
                  bottom={chartBounds.bottom}
                  color={colors[colorSchemeKey].content.accent}
                  strokeWidth={1}
                  style="stroke"
                />

                {/* Y1 Indicator Circle & Label */}
                <Circle
                  cx={markerXPos}
                  cy={y1MarkerYPos}
                  r={6}
                  color={color1}
                />
                <SkiaText 
                    font={font} 
                    x={labelXPos} 
                    y={y1LabelYPos} 
                    text={y1LabelText} 
                    color={colors[colorSchemeKey].content.primary}
                />

                {/* Y2 Indicator Circle & Label (only if y2 exists) */}
                {chartData[0].y2 !== undefined && (
                  <>
                    <Circle
                      cx={markerXPos}
                      cy={y2MarkerYPos}
                      r={6}
                      color={color2 || '#000'}
                    />
                    <SkiaText 
                        font={font} 
                        x={labelXPos} 
                        y={y2LabelYPos} 
                        text={y2LabelText} 
                        color={colors[colorSchemeKey].content.primary}
                    />
                  </>
                )}
              </>
            )}
            </>
          )}}
        </CartesianChart>
      </View>
  );
};

/**
 * Draws the linear chart fill directly with Skia, avoiding Victory's Area
 * helper while we isolate an SDK 58 native runtime failure in its path builder.
 */
const StaticArea = ({
  points,
  y0,
  color,
  top,
  bottom,
}: {
  points: PointsArray;
  y0: number;
  color: string;
  top: number;
  bottom: number;
}) => {
  const path = React.useMemo(() => {
    const validPoints = points.filter(
      (point): point is typeof point & { y: number } =>
        typeof point.y === 'number' && Number.isFinite(point.y)
    );
    const builder = Skia.PathBuilder.Make();
    if (validPoints.length === 0) return builder.build();

    builder.moveTo(validPoints[0].x, validPoints[0].y);
    for (let index = 1; index < validPoints.length; index += 1) {
      builder.lineTo(validPoints[index].x, validPoints[index].y);
    }
    builder
      .lineTo(validPoints[validPoints.length - 1].x, y0)
      .lineTo(validPoints[0].x, y0)
      .close();
    return builder.build();
  }, [points, y0]);

  return (
    <SkiaPath path={path} style="fill">
      <LinearGradient
        start={vec(0, top)}
        end={vec(0, bottom)}
        colors={[`${color}dd`, `${color}00`]}
      />
    </SkiaPath>
  );
};


type CursorLineProps = Omit<SkiaLineProps, 'p1' | 'p2'> & {
  xPosition: SharedValue<number>;
  top: number;
  bottom: number;
}
// genius workaround to use derivedValue for pressState.x.position.value and local values for chartBounds
const CursorLine = ({ xPosition, top, bottom, ...props } : CursorLineProps) => {
  // can use useDerivedValue here because this is a standard component
  const p1 = useDerivedValue(() => vec(xPosition.value, top), [top]);
  const p2 = useDerivedValue(() => vec(xPosition.value, bottom), [bottom]);

  return <SkiaLine  
  p1={p1}
  p2={p2}
  {...props}
  />;
};
