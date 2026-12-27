import InputDialog from '@/components/input-dialogs/category-input-dialog';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import colors from '@/constants/nativewindColors';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, TouchableOpacity, useColorScheme, View } from 'react-native';
import StandardScreen from '@/components/screens/standard-screen';

import { useCategories } from '@/context/category-context';

import ColorPicker from '@/components/elements/color-picker';
import { isDeepEqual } from '@/functions/handling';
import { getListEdgeRounding } from '@/functions/list-styles';
import { useConfirmBackNavigation } from '@/hooks/use-confirm-back-navigation';
import { Category, Keyword } from '@/types/models';
import { FlashList } from '@shopify/flash-list';
import { twMerge } from 'tailwind-merge';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CategoryKeywords = () => {
    const { id } = useLocalSearchParams<{ id?: string }>();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const colorSchemeKey = useColorScheme() === 'dark' ? 'dark' : 'light';
    const { categories, setCategories } = useCategories();
    const saved = categories.find(c => c.id === id);
    const [draft, setDraft] = useState<{ base: Category; value: Category }>();
    const localCategory = saved && (draft?.value ?? saved);
    
    const [addKeywordModalVisible, setAddKeywordModalVisible] = useState(false);
    const hasChanges = !!(localCategory && draft);
    
    // intercept router.back()
    const { confirmBack, allowNextNavigation } = useConfirmBackNavigation(hasChanges);

    if (!localCategory) {
      return (
      <StandardScreen headingSize="heading2" title="Category not found" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />} />
      );
    }

    const editCategory = (update: (category: Category) => Category) => {
      setDraft(current => {
        const base = current?.base ?? localCategory;
        const value = update(current?.value ?? base);
        return isDeepEqual(base, value) ? undefined : { base, value };
      });
    };

    const addKeyword = (value : string) => {
        if(!value.trim()) return;
        editCategory(category => ({...category, keywords : [...category.keywords, { id: Date.now().toString(), word: value.trim() } ]}));
      }

    const changeColor = (color : string) => {
        editCategory(category => ({...category, color}));
    }

    const removeKeyword = (keywordId : string) => {
        editCategory(category => ({...category, keywords: category.keywords.filter(k => k.id !== keywordId) }));
    }

    const saveToGlobalCategories = () => {
      setCategories(prev => prev.map(c => (c.id === id ? localCategory : c)));
    }

    const renderItem = ({ item, index }: { item: Keyword; index: number }) => (
    <View
      className={`flex-row h-12 items-center justify-between px-3 border-b border-light-outline-default/40 dark:border-dark-outline-default/40 ${getListEdgeRounding(index, localCategory.keywords.length)}`}
      style={{backgroundColor: localCategory.color ?? (colors[colorSchemeKey].content.accent)}}
    >
      <Text className={className.text.item}>{item.word}</Text>
      <View className="flex-row">
        <TouchableOpacity onPress={() => removeKeyword(item.id)} className={className.button.icon}>
          <IconSymbol size={28} name="delete" color={colors[colorSchemeKey].content.negative} />
        </TouchableOpacity>
      </View>
    </View>
    );

    return (
    <>
    <Stack.Screen options={{title: `${localCategory.name}`}}/>
    <StandardScreen headingSize="heading2" title="Category keywords" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => confirmBack(() => router.back())} />} headerActions={hasChanges ? (
      <TouchableOpacity
        className={className.button.primary}
        onPress={() => {
          saveToGlobalCategories();
          allowNextNavigation();
          router.back();
        }}>
        <IconSymbol size={28} name="done" color={colors[colorSchemeKey].content.onAccent}/>
      </TouchableOpacity>
    ) : null}>

      <View className="mb-5">
        <Text className={twMerge(className.text.heading3,"mb-1")}>Colour</Text>
      <ColorPicker
       selectedColor={localCategory.color} 
       onSelectColor={(color) => changeColor(color)}/>
      </View>

      <View className={twMerge(className.header, "mb-1")}>
        <Text className={twMerge(className.text.heading3,"mb-1")}>Keywords</Text>
        <View className="flex-row mb-1">
          <TouchableOpacity className={className.button.secondary}
            onPress = {() => setAddKeywordModalVisible(true)}>
              <Text className="text-3xl text-center text-light-content-primary dark:text-dark-content-primary">
                {"+"}
              </Text>
            </TouchableOpacity>
          </View>
      </View>
      <Text className={twMerge(className.text.footnote,"mb-2")}>If a transaction&apos;s category is set to &quot;automatic&quot;, the transaction will automatically be scanned for these keywords</Text>
      
      <FlashList
        data={localCategory.keywords}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}
      />
      
      <InputDialog visible={addKeywordModalVisible}
      title="Add Keyword"
      onCancel = {() => setAddKeywordModalVisible(false)}
      onSubmit = {async (value : string) => {
        addKeyword(value);
        setAddKeywordModalVisible(false)
      }}>
      </InputDialog>
    </StandardScreen>
    </>
  );
}


export default CategoryKeywords;
