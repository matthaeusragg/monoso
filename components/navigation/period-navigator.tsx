import { useAppTheme } from '@/hooks/use-app-theme';
import { className } from "@/constants/classNames";
import { useAnalytics } from "@/context/analytics-context";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Text, View } from "react-native";
import TouchableOpacity from "@/components/elements/themed-touchable-opacity";
import { twMerge } from "tailwind-merge";

type PeriodNavigatorProps = {
  periods?: Date[];
  index?: number;
  onChange?: (newIndex: number) => void;
  formatLabel?: (start: Date | null, end: Date | null) => string;
};

// thought about using React.useMemo here, but it seems like this is unnecessary
export function getPeriodDates(periods: Date[], index: number) {
  return(
    {
      start: index >= 1 ? periods[index - 1] : null,
      end: index < periods.length ? periods[index] : null,
    }
  );
}

export function PeriodNavigator({
  periods: providedPeriods,
  index: providedIndex,
  onChange: providedOnChange,
  formatLabel = (start, end) =>
    `${start ? start.toDateString() : ""} – ${end ? end.toDateString() : ""}`,
}: PeriodNavigatorProps) {
  const analytics = useAnalytics();
  const periods = providedPeriods ?? analytics.periods;
  const index = providedIndex ?? analytics.periodsIndex;
  const onChange = providedOnChange ?? analytics.setPeriodsIndex;
  const themeColors = useAppTheme();
  const hasPrev = index > 1;
  const hasNext = index < periods.length - 1;

  const {start, end} = getPeriodDates(periods, index);

  const goPrev = () => {
    if (hasPrev) onChange(index - 1);
  };

  const goNext = () => {
    if (hasNext) onChange(index + 1);
  };

  return (
      <View className="flex-row items-center justify-between px-2">
        <TouchableOpacity
          onPress={goPrev}
          accessibilityRole="button"
          accessibilityLabel="Previous period"
          disabled={!hasPrev}
          className={twMerge("rounded-xl p-2", hasPrev && className.surface.press)}
        >
          <Ionicons name="chevron-back" size={24} color={hasPrev ? themeColors.content.primary : themeColors.content.disabled}/>
        </TouchableOpacity>

        <Text className={twMerge(className.text.paragraph, "text-base font-medium text-center")}>
          {formatLabel(start, end)}
        </Text>

        <TouchableOpacity
          onPress={goNext}
          accessibilityRole="button"
          accessibilityLabel="Next period"
          disabled={!hasNext}
          className={twMerge("rounded-xl p-2", hasNext && className.surface.press)}
        >
          <Ionicons name="chevron-forward" size={24} color={hasNext ? themeColors.content.primary : themeColors.content.disabled} />
        </TouchableOpacity>
      </View>
  );
}
