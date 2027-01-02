import CategoryInputDialog from '@/components/input-dialogs/category-input-dialog';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import CategorySwatch from '@/components/elements/category-swatch';
import { useAppTheme } from '@/hooks/use-app-theme';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import StandardScreen from '@/components/screens/standard-screen';
import Sortable from 'react-native-sortables';

import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { useCategories } from '@/context/category-context';
import { isDeepEqual } from '@/functions/handling';
import { getListEdgeRounding } from '@/functions/list-styles';
import { mergeRecords } from '@/services/account/sync';
import { Category } from '@/types/models';

const CategoriesTab = () => {
  const router = useRouter();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  // the globally used categories array
  const { categories, setCategories, addCategory } = useCategories();
  const scrollableRef = useAnimatedRef<ScrollView>();
  const [listWidth, setListWidth] = useState(0);
  // the categories used on this screen, save globally only upon clicking "Save" or when adding
  const [categoryDraft, setCategoryDraft] = useState({ source: categories, value: categories });
  const localCategories = useMemo(() => mergeRecords(categoryDraft.source, categoryDraft.value, categories), [categoryDraft, categories]);
  const [editMode, setEditMode] = useState(false);
  const [addCategoryModalVisible, setAddCategoryModalVisible] = useState(false);
  const hasChanges = useMemo(() => !isDeepEqual(localCategories, categories), [localCategories, categories]);

  /**
   * removeCategory but for localCategories
   * @param id the category's id 
   */
  const updateLocalCategories = (update: Category[] | ((current: Category[]) => Category[])) => {
    setCategoryDraft(current => {
      const base = mergeRecords(current.source, current.value, categories);
      const value = typeof update === 'function' ? update(base) : update;
      return { source: categories, value };
    });
  }

  const removeLocalCategory = (id : string) => {
    updateLocalCategories(prev => prev.filter(c => c.id !== id));
  }

  /**
   * open an alert modal and run removeLocalCategory(item.id) upon user confirmation
   * @param item The category pending deletion
   */
  const handleRemoveLocalCategory = (item: Category) => {
    Alert.alert(
      "Delete category?",
      `Are you sure you want to delete the category ${item.name}?`,
      [
        {text: "Cancel", style: "cancel"},
        {text: "Delete", style: "destructive", onPress: () => removeLocalCategory(item.id)}
      ]
    )
  };

  const renderItem = (item: Category, index: number) => {
    const rowRounding = getListEdgeRounding(index, localCategories.length);
    const rowStyle = {
      minHeight: 48,
      paddingVertical: 0,
    };
    const rowContents = (
      <>
        <View className="flex-1 flex-row items-center">
          <CategorySwatch color={item.color} />
          <Text className={`flex-1 ${className.text.item}`}>{item.name}</Text>
        </View>
        {editMode && (
          <View className="flex-row">
            <Sortable.Handle>
              <View className={className.button.icon}>
                <IconSymbol size={28} name="line.3.horizontal" color={theme.content.primary} />
              </View>
            </Sortable.Handle>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`} onPress={() => handleRemoveLocalCategory(item)} className={className.button.icon}>
              <IconSymbol size={28} name="trash" color={theme.content.error} />
            </TouchableOpacity>
          </View>
        )}
      </>
    );

    return editMode ? (
      <View className={`${className.item} ${rowRounding}`} style={rowStyle}>
        {rowContents}
      </View>
    ) : (
      <TouchableOpacity
        className={`${className.item} ${rowRounding} ${className.surface.press}`}
        accessibilityRole="button"
        style={rowStyle}
        onPress={() => router.push(`/category-keywords/${item.id}`)}
      >
        {rowContents}
      </TouchableOpacity>
    );
  };

  return (
    <StandardScreen title="Categories" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />} headerActions={
      <>
        {!editMode && (<TouchableOpacity className={className.button.secondary}
          accessibilityRole="button" accessibilityLabel="Add category"
          onPress = {() => setAddCategoryModalVisible(true)}>
          <Text className="text-5xl text-center text-light-content-primary dark:text-dark-content-primary">{"+"}</Text>
        </TouchableOpacity>)}
        <TouchableOpacity
          className={hasChanges ? className.button.primary : className.button.secondary}
          accessibilityRole="button" accessibilityLabel={editMode ? "Done editing categories" : "Edit categories"}
          onPress={() => {
            if(hasChanges) {
              setCategories(current => mergeRecords(categoryDraft.source, categoryDraft.value, current));
              setCategoryDraft({ source: categories, value: categories });
            }
            setEditMode(!editMode);
          }}>
          {editMode ? <IconSymbol size={28} name="checkmark" color={ hasChanges ? theme.content.onAccent : theme.content.primary}/> : <IconSymbol size={28} name="pencil" color={ theme.content.primary } />}
        </TouchableOpacity>
      </>
    }>
      <Animated.ScrollView
        ref={scrollableRef}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}
        onLayout={({ nativeEvent }) => setListWidth(nativeEvent.layout.width)}
      >
        <Sortable.Flex
          flexDirection="column"
          width={listWidth || 'fill'}
          customHandle
          scrollableRef={scrollableRef}
          onDragEnd={({ order }) => updateLocalCategories(order(localCategories))}
        >
          {localCategories.map((item, index) => (
            <View key={item.id} style={{ width: listWidth || '100%' }}>
              {renderItem(item, index)}
            </View>
          ))}
        </Sortable.Flex>
      </Animated.ScrollView>
      <CategoryInputDialog visible={addCategoryModalVisible}
      title="Add Category"
      onCancel = {() => setAddCategoryModalVisible(false)}
      onSubmit = {(value: string, color?: string) => {
        addCategory({ id: Platform.OS === 'web' ? Date.now().toString() : randomUUID(), name: value.trim(), color: color ?? "", keywords: [] });
        setAddCategoryModalVisible(false)
      }}
      showColorPicker = {true}>
      </CategoryInputDialog>
    </StandardScreen>
  );
}

export default CategoriesTab;
