import CustomHeader from '@/components/elements/custom-header';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { className } from '@/constants/classNames';
import { useRouter } from 'expo-router';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AccountScreen() {
  const router = useRouter();
  return (
    <SafeAreaView className={className.container}>
      <CustomHeader
        name="Account"
        leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}
      />
      <View className="items-start">
        <TouchableOpacity className={className.button.secondary} accessibilityRole="button" onPress={() => {}}>
          <Text className={className.text.strong2}>Sign in</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
