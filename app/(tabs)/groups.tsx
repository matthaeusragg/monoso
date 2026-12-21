import CustomHeader from '@/components/elements/custom-header';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { className } from '@/constants/classNames';
import { useRouter } from 'expo-router';
import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function GroupsScreen() {
  const router = useRouter();
  return (
    <SafeAreaView className={className.container}>
      <CustomHeader
        headingSize="heading1"
        name="Groups"
        leading={<HeaderIconButton label="Account" icon="person.crop.circle" onPress={() => router.push('/account')} />}
      />
    </SafeAreaView>
  );
}
