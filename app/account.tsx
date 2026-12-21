import StandardScreen from '@/components/screens/standard-screen';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { className } from '@/constants/classNames';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <StandardScreen title="Account" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}>
        <TouchableOpacity className={className.button.secondary} accessibilityRole="button" onPress={() => {}}>
          <Text className={className.text.strong2}>Sign in</Text>
        </TouchableOpacity>
      </ScrollView>
    </StandardScreen>
  );
}
