import CategoryInputDialog from '@/components/input-dialogs/category-input-dialog';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import colors from '@/constants/nativewindColors';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Text, TouchableOpacity, useColorScheme, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import Sortable from 'react-native-sortables';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import CustomHeader from '@/components/elements/custom-header';
import { useCategories } from '@/context/category-context';
import { categoriesInDraftOrder } from '@/functions/category-ordering';
import { isDeepEqual } from '@/functions/handling';
import { Category } from '@/types/models';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';

const CategoriesTab = () => {
  const router = useRouter();
  const colorSchemeKey = useColorScheme() === 'dark' ? 'dark' : 'light';
  const insets = useSafeAreaInsets(); // used so that I can use manual extra padding to the flatlist so that it does not hide under the tabbar

  // the globally used categories array
  const { categories, setCategories, addCategory } = useCategories();
  const scrollableRef = useAnimatedRef<ScrollView>();
  const [listWidth, setListWidth] = useState(0);
  // the categories used on this screen, save globally only upon clicking "Save" or when adding
  const [categoryDraft, setCategoryDraft] = useState({ source: categories, value: categories });
  const localCategories = categoryDraft.source === categories ? categoryDraft.value : categories;
  const [editMode, setEditMode] = useState(false);
  const [addCategoryModalVisible, setAddCategoryModalVisible] = useState(false);
  const localCategories = useMemo(() => {
    return categoriesInDraftOrder(categories, localCategoryIds);
  }, [categories, localCategoryIds]);
  const hasChanges = useMemo(() => !isDeepEqual(localCategories, categories), [localCategories, categories]);

  /**
   * removeCategory but for localCategories
   * @param id the category's id 
   */
  const updateLocalCategories = (update: Category[] | ((current: Category[]) => Category[])) => {
    setCategoryDraft(current => {
      const base = current.source === categories ? current.value : categories;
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
  const handleRemoveLocalCategory = useCallback((item : Category) => {
    Alert.alert(
      "Delete category?",
      `Are you sure you want to delete the category ${item.name}?`,
      [
        {text: "Cancel", style: "cancel"},
        {text: "Delete", style: "destructive", onPress: () => removeLocalCategory(item.id)}
      ]
    )
  }, [removeLocalCategory]);

  const renderItem = (item: Category) => {
    const rowStyle = {
      backgroundColor: item.color ?? colors[colorSchemeKey].content.accent,
      minHeight: 48,
      paddingVertical: 0,
    };
    const rowContents = (
      <>
        <Text className={className.text.item}>{item.name}</Text>
        {editMode && (
          <View className="flex-row">
            <Sortable.Handle>
              <View className={className.button.icon}>
                <IconSymbol size={28} name="reorder" color={colors[colorSchemeKey].surface.sunken} />
              </View>
            </Sortable.Handle>
            <TouchableOpacity onPress={() => handleRemoveLocalCategory(item)} className={className.button.icon}>
              <IconSymbol size={28} name="delete" color={colors[colorSchemeKey].content.negative} />
            </TouchableOpacity>
          </View>
        )}
      </>
    );

    return editMode ? (
      <View className={className.item} style={rowStyle}>
        {rowContents}
      </View>
    ) : (
      <TouchableOpacity
        className={className.item}
        style={rowStyle}
        onPress={() => router.push(`/categories/${item.id}`)}
      >
        {rowContents}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView className={className.container} style={{paddingBottom: insets.bottom + 25}}> 
    {/* manual extra padding for tabbar */}
      <CustomHeader name="Categories" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
        {!editMode && (<TouchableOpacity className={className.button.secondary}
          onPress = {() => setAddCategoryModalVisible(true)}>
          <Text className="text-5xl text-center text-light-content-primary dark:text-dark-content-primary">
            {"+"}
          </Text>
        </TouchableOpacity>)}
        <TouchableOpacity 
          className={
            hasChanges
            ? className.button.primary
            : className.button.secondary
          } 
          onPress={() => {
            if(hasChanges) {
              setCategories(localCategories);
              setCategoryDraft({ source: localCategories, value: localCategories });
            }
            setEditMode(!editMode);
          }
        }>
            {editMode ? <IconSymbol size={28} name="done" color={ hasChanges ? colors[colorSchemeKey].content.onAccent : colors[colorSchemeKey].content.primary}/> : <IconSymbol size={28} name="edit" color={ colors[colorSchemeKey].content.primary } />}
        </TouchableOpacity>
      </CustomHeader>

      <Animated.ScrollView
        ref={scrollableRef}
        className="flex-1 rounded-2xl"
        onLayout={({ nativeEvent }) => setListWidth(nativeEvent.layout.width)}
      >
        <Sortable.Flex
          flexDirection="column"
          alignItems="stretch"
          width={listWidth || 'fill'}
          customHandle
          scrollableRef={scrollableRef}
          onDragEnd={({ order }) => updateLocalCategories(order(localCategories))}
        >
          {localCategories.map(item => (
            <View key={item.id} style={{ width: listWidth || '100%' }}>
              {renderItem(item)}
            </View>
          ))}
        </Sortable.Flex>
      </Animated.ScrollView>
      <CategoryInputDialog visible={addCategoryModalVisible}
      title="Add Category"
      onCancel = {() => setAddCategoryModalVisible(false)}
      onSubmit = {(value : string, color : string) => {
        addCategory({ id : Date.now().toString(), name: value.trim(), color : color, keywords: [] });
        setAddCategoryModalVisible(false)
      }}
      showColorPicker = {true}>
      </CategoryInputDialog>
    </SafeAreaView>
  );
}

export default CategoriesTab;

// const className = classNameheet.create({
//   container: { flex: 1, padding: 16 },
//   header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
//   title: { fontSize: 24, fontWeight: 'bold' },
//   item: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderBottomWidth: 1 , backgroundColor: 'yellow'},
//   itemText: { fontSize: 18 },
//   delete: { color: 'red', marginLeft: 12 },
//   addRow: { flexDirection: 'row', marginBottom: 12 },
//   input: { flex: 1, borderWidth: 1, padding: 8, marginRight: 8 }
// });

// const styleClasses = {
//   container: "flex-1 p-4",
//   header: "flex-row justify-between mb-4",
//   title: "text-2xl font-bold",
//   item: "flex-row justify-between p-3 border-b bg-light-item dark:bg-dark-item",
//   itemText: "text-lg text-light-content-onAccent dark:text-dark-content-onAccent",
//   delete: "text-red-500 ml-3",
//   addRow: "flex-row mb-3",
//   input: "flex-1 border p-2 mr-2"
// };
