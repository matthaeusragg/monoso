import { AccountFlowProvider } from '@/components/account/account-flow';
import { Stack } from 'expo-router';

export const unstable_settings = {
  anchor: 'index',
};

export default function AccountLayout() {
  return (
    <AccountFlowProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </AccountFlowProvider>
  );
}
