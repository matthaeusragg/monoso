import "@/styles/global.css";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { AnalyticsProvider } from '@/context/analytics-context';
import { AccountProvider } from '@/context/account-context';
import { CategoryProvider } from '@/context/category-context';
import { CurrencySelectionProvider } from '@/context/currency-selection';
import { SettingsProvider } from '@/context/settings-context';
import { TransactionProvider } from '@/context/transaction-context';
import { useThemeScheme } from '@/hooks/use-app-theme';

import colors from "@/constants/nativewindColors";
import { KeyboardProvider } from 'react-native-keyboard-controller';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayout() {
  const scheme = useThemeScheme();
  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.classList.toggle('dark', scheme === 'dark');
    }
  }, [scheme]);

  const navigationColors = colors[scheme].theme;
  const CustomTheme = {
    ...(scheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: navigationColors,
  };

  return (
    <KeyboardProvider>
      <AccountProvider>
      <CategoryProvider>
        <TransactionProvider>
          <SettingsProvider>
            <AnalyticsProvider>
      <ThemeProvider value={CustomTheme}>
        <CurrencySelectionProvider>
        <Stack screenOptions={{ contentStyle: { backgroundColor: navigationColors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="account" options={{ headerShown: false }} />
          <Stack.Screen name="group-create" options={{ headerShown: false }} />
          <Stack.Screen name="group-invite" options={{ headerShown: false }} />
          <Stack.Screen name="currency-picker" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/index" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/activity" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/balances" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/expense" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/expense-edit" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/payment" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/payment-edit" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/invitations" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/members" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/member/[memberId]" options={{ headerShown: false }} />
          <Stack.Screen name="group/[id]/settings" options={{ headerShown: false }} />
          <Stack.Screen name="categories" options={{ headerShown: false }} />
          <Stack.Screen name="category-keywords/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="category-analysis/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="transactions" options={{ headerShown: false }} />
          <Stack.Screen name="transaction/[id]" options={{ headerShown: false }} />
        </Stack>
        </CurrencySelectionProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      </ThemeProvider>
      </AnalyticsProvider>
      </SettingsProvider>
      </TransactionProvider>
      </CategoryProvider>
      </AccountProvider>
      </KeyboardProvider>
  );
}


export default RootLayout;
