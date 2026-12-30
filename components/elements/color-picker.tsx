import { IconSymbol } from '@/components/ui/icon-symbol';
import { CATEGORY_PRESETS, categoryCheckmarkColor, categoryDisplayColor, findCategoryPreset } from '@/constants/categoryColors';
import { useAppTheme, useThemeScheme } from '@/hooks/use-app-theme';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import CategorySwatch from './category-swatch';

interface ColorPickerProps {
  selectedColor?: string | null;
  onSelectColor: (color: string) => void;
  existing?: { color?: string | null; restore: () => void };
}

export default function ColorPicker({ onSelectColor, selectedColor, existing }: ColorPickerProps) {
  const scheme = useThemeScheme();
  const theme = useAppTheme();
  const preset = findCategoryPreset(selectedColor);
  const choices = CATEGORY_PRESETS.map(option => ({
    name: option.name, stored: option.stored, fill: option[scheme], selected: option === preset,
  }));

  const showExisting = existing && !findCategoryPreset(existing.color);
  const showPreview = existing || selectedColor;
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const selectedIndex = preset ? CATEGORY_PRESETS.indexOf(preset) + (showExisting ? 1 : 0) : showExisting ? 0 : -1;
  useEffect(() => {
    if (selectedIndex < 0 || !viewportWidth || !contentWidth) return;
    // Keep the checked choice in view on open, even when it is at the far end of the picker.
    const choiceCenter = 4 + selectedIndex * 56 + 24;
    const x = Math.max(0, Math.min(choiceCenter - viewportWidth / 2, contentWidth - viewportWidth));
    scrollView.current?.scrollTo({ x, animated: false });
  }, [selectedIndex, viewportWidth, contentWidth]);
  const surface = theme.surface[existing ? 'main' : 'elevated'];
  return (
    <View>
      {showPreview && <View className="mt-2 flex-row items-center">
        <CategorySwatch color={selectedColor} />
        <Text className="text-sm text-light-content-secondary dark:text-dark-content-secondary">
          {preset?.name ?? 'Existing color'}
        </Text>
      </View>}
      <ScrollView
        ref={scrollView}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={event => setViewportWidth(event.nativeEvent.layout.width)}
        onContentSizeChange={setContentWidth}
        contentContainerClassName="gap-2 px-1 py-1"
        className="mt-3 mb-2"
      >
        {showExisting && <ColorChoice
          name="Existing color"
          fill={categoryDisplayColor(existing.color, scheme)}
          selected={selectedColor === existing.color}
          ring={theme.content.accent}
          surface={surface}
          onPress={existing.restore}
        />}
        {choices.map(choice => <ColorChoice
          key={choice.stored}
          name={choice.name}
          fill={choice.fill}
          selected={choice.selected}
          ring={theme.content.accent}
          surface={surface}
          onPress={() => {
            if (!choice.selected) onSelectColor(choice.stored);
          }}
        />)}
      </ScrollView>
    </View>
  );
}

function ColorChoice({ name, fill, selected, ring, surface, onPress }: {
  name: string;
  fill: string;
  selected: boolean;
  ring: string;
  surface: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ checked: selected, selected }}
      aria-checked={selected}
      onPress={onPress}
      className="h-12 w-12 items-center justify-center rounded-full border-2 active:scale-95 focus:border-light-outline-focus dark:focus:border-dark-outline-focus"
      style={{ borderColor: selected ? ring : 'transparent', backgroundColor: surface }}
    >
      <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: fill }}>
        {selected && <IconSymbol size={20} name="checkmark" color={categoryCheckmarkColor(fill)} />}
      </View>
    </Pressable>
  );
}
