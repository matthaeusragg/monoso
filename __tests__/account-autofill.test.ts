import { expect, jest, test } from '@jest/globals';
import React, { createElement, type ReactElement } from 'react';
import { TextInput } from 'react-native';
import AccountScreen from '@/app/account';

jest.mock('react-native', () => {
  const contents = ({ children }: { children?: React.ReactNode }) => children;
  return {
    ScrollView: contents,
    Text: contents,
    TextInput: jest.fn(() => null),
    TouchableOpacity: contents,
    View: contents,
    useColorScheme: () => 'light',
  };
});
jest.mock('@/components/screens/standard-screen', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('@/components/navigation/header-icon-button', () => ({ HeaderIconButton: () => null }));
jest.mock('@/components/ui/icon-symbol', () => ({ IconSymbol: () => null }));
jest.mock('@/context/account-context', () => ({ useAccount: () => ({ ready: true, enabled: true }) }));
jest.mock('expo-router', () => ({ usePreventRemove: jest.fn(), useRouter: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));

const { renderToStaticMarkup } = jest.requireActual<{
  renderToStaticMarkup: (element: ReactElement) => string;
}>('react-dom/server');

function renderForm(form: string) {
  const inputs = jest.mocked(TextInput);
  inputs.mockClear();
  const state = jest.spyOn(React, 'useState').mockReturnValueOnce([form, jest.fn()]);
  try {
    renderToStaticMarkup(createElement(AccountScreen));
    return inputs.mock.calls.map(([props]) => props);
  } finally {
    state.mockRestore();
  }
}

test.each([
  ['sign-in', 'Password', 'current-password'],
  ['sign-up', 'Password', 'new-password'],
  ['reset', 'New password', 'new-password'],
])('%s identifies the email and password as credentials', (form, passwordLabel, passwordHint) => {
  expect(renderForm(form)).toEqual(expect.arrayContaining([
    expect.objectContaining({ accessibilityLabel: 'Email address', inputMode: 'email', autoComplete: 'username', importantForAutofill: 'yes' }),
    expect.objectContaining({ accessibilityLabel: passwordLabel, autoComplete: passwordHint, importantForAutofill: 'yes', secureTextEntry: true }),
  ]));
});

test('requesting a reset code offers email address autofill', () => {
  expect(renderForm('request-reset')).toEqual([
    expect.objectContaining({ accessibilityLabel: 'Email address', inputMode: 'email', autoComplete: 'email' }),
  ]);
});
