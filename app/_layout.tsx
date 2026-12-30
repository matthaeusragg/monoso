import "@/styles/global.css";
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { AnalyticsProvider } from '@/context/analytics-context';
import { AccountProvider } from '@/context/account-context';
import { CategoryProvider } from '@/context/category-context';
import { CurrencySelectionProvider } from '@/context/currency-selection';
import { SettingsProvider } from '@/context/settings-context';
import { TransactionProvider } from '@/context/transaction-context';
import { useColorScheme } from '@/hooks/use-color-scheme';

import colors from "@/constants/nativewindColors";
import { KeyboardProvider } from 'react-native-keyboard-controller';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootLayout() {
  const isDarkMode = useColorScheme() === 'dark';
  const SchemeTheme = isDarkMode ? DarkTheme : DefaultTheme;
  const CustomTheme = {
    ...SchemeTheme, 
    colors: {
      ...SchemeTheme.colors,
      ...colors[isDarkMode ? 'dark' : 'light'].theme, // overwrite what's provided in nativewindColors.ts
    }
  }

  return (
    <KeyboardProvider>
      <AccountProvider>
      <CategoryProvider>
        <TransactionProvider>
          <SettingsProvider>
            <AnalyticsProvider>
      <ThemeProvider value={CustomTheme}>
        <CurrencySelectionProvider>
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors[isDarkMode ? 'dark' : 'light'].theme.background } }}>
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
        <StatusBar style="auto" />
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
