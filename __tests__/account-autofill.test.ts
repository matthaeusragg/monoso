import { beforeEach, expect, jest, test } from '@jest/globals';
import React, { createElement, type ReactElement } from 'react';
import { TextInput, TouchableOpacity, type GestureResponderEvent } from 'react-native';
import AccountScreen from '@/app/account';
import ChangePasswordScreen from '@/app/account/change-password';
import ConfirmPasswordChangeScreen from '@/app/account/confirm-password-change';
import CreateAccountScreen from '@/app/account/create-account';
import SignInScreen from '@/app/account/sign-in';
import ResetPasswordScreen from '@/app/account/reset-password';
import ConfirmResetScreen from '@/app/account/confirm-reset';
import { useAccount } from '@/context/account-context';
import { useNavigation, useRouter } from 'expo-router';

const mockSetResendSeconds = jest.fn();
let mockResendSeconds = 0;

jest.mock('react-native', () => {
  const contents = ({ children }: { children?: React.ReactNode }) => children;
  return {
    ScrollView: contents,
    Text: contents,
    TextInput: jest.fn(() => null),
    TouchableOpacity: jest.fn(contents),
    View: contents,
    useColorScheme: () => 'light',
  };
});
jest.mock('@/components/screens/standard-screen', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('@/components/navigation/header-icon-button', () => ({ HeaderIconButton: () => null }));
jest.mock('@/components/ui/icon-symbol', () => ({ IconSymbol: () => null }));
jest.mock('@/context/account-context', () => ({ useAccount: jest.fn() }));
jest.mock('@/components/account/account-flow', () => ({
  useAccountFlow: () => ({ email: '', setNotice: jest.fn(), resendSeconds: mockResendSeconds, setResendSeconds: mockSetResendSeconds }),
}));
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
  useNavigation: jest.fn(),
  usePreventRemove: jest.fn(() => () => {}),
  useRouter: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));

const { renderToStaticMarkup } = jest.requireActual<{
  renderToStaticMarkup: (element: ReactElement) => string;
}>('react-dom/server');

const push = jest.fn();
const back = jest.fn();
const dispatch = jest.fn();
const index = { key: 'account-index', name: 'index' };
const changePassword = { key: 'change-password', name: 'change-password' };
const confirmChange = { key: 'confirm-change', name: 'confirm-password-change' };
const accountStack = {
  key: 'account-stack', index: 2, routes: [index, changePassword, confirmChange],
  routeNames: [index.name, changePassword.name, confirmChange.name],
  routeKeySeq: 3, stale: false, type: 'stack',
};
const accountUser = { id: 'test-account', email: 'account@example.test', emailVerified: true };

function mockAccount(overrides: Partial<ReturnType<typeof useAccount>> = {}) {
  const account: Partial<ReturnType<typeof useAccount>> = { ready: true, enabled: true, ...overrides };
  jest.mocked(useAccount).mockReturnValue(account as ReturnType<typeof useAccount>);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockResendSeconds = 0;
  mockAccount();
  jest.mocked(useRouter).mockReturnValue({ push, back } as unknown as ReturnType<typeof useRouter>);
  jest.mocked(useNavigation).mockReturnValue({ getState: () => accountStack, dispatch } as unknown as ReturnType<typeof useNavigation>);
});

function renderForm(screen: () => ReactElement) {
  const inputs = jest.mocked(TextInput);
  inputs.mockClear();
  renderToStaticMarkup(createElement(screen));
  return inputs.mock.calls.map(([props]) => props);
}

test.each([
  ['sign-in', SignInScreen, 'Password', 'current-password'],
  ['sign-up', CreateAccountScreen, 'Password', 'new-password'],
  ['reset', ConfirmResetScreen, 'New password', 'new-password'],
])('%s identifies the email and password as credentials', (_name, screen, passwordLabel, passwordHint) => {
  expect(renderForm(screen)).toEqual(expect.arrayContaining([
    expect.objectContaining({ accessibilityLabel: 'Email address', inputMode: 'email', autoComplete: 'username', importantForAutofill: 'yes' }),
    expect.objectContaining({ accessibilityLabel: passwordLabel, autoComplete: passwordHint, importantForAutofill: 'yes', secureTextEntry: true }),
  ]));
});

test('requesting a reset code offers email address autofill', () => {
  expect(renderForm(ResetPasswordScreen)).toEqual([
    expect.objectContaining({ accessibilityLabel: 'Email address', inputMode: 'email', autoComplete: 'email' }),
  ]);
});

function button(name: string) {
  const props = jest.mocked(TouchableOpacity).mock.calls
    .map(([value]) => value)
    .find(value => React.isValidElement<{ children: string }>(value.children) && value.children.props.children === name);
  if (!props?.onPress) throw new Error(`Could not find button: ${name}`);
  return { props, press: () => props.onPress?.({} as GestureResponderEvent) };
}

function settlePress() {
  return new Promise<void>(resolve => setImmediate(resolve));
}

test('sign out and delete use the destructive theme on secondary buttons', () => {
  mockAccount({ user: accountUser });
  renderToStaticMarkup(createElement(AccountScreen));
  for (const title of ['Sign out', 'Delete account']) {
    const { props } = button(title);
    expect(props.className).toContain('bg-light-surface-sunken');
    expect(props.className).toContain('border-light-content-error');
    expect(props.children).toEqual(expect.objectContaining({
      props: expect.objectContaining({ className: expect.stringContaining('text-light-content-error') }),
    }));
  }
});

test('requesting a password change code pushes the confirmation screen after the request finishes', async () => {
  let sendCode!: () => void;
  const request = new Promise<string>(resolve => { sendCode = () => resolve('Code sent'); });
  const requestReset = jest.fn<ReturnType<typeof useAccount>['requestReset']>(() => request);
  mockAccount({ user: accountUser, requestReset });
  renderToStaticMarkup(createElement(ChangePasswordScreen));
  button('Send password change code').press();
  expect(requestReset).toHaveBeenCalledWith(accountUser.email);
  expect(push).not.toHaveBeenCalled();
  sendCode();
  await settlePress();
  expect(push).toHaveBeenCalledWith('/account/confirm-password-change');
  expect(mockSetResendSeconds).toHaveBeenCalledWith(30);
  expect(dispatch).not.toHaveBeenCalled();
});

test('a failed password change code request leaves the current screen in place', async () => {
  const requestReset = jest.fn<ReturnType<typeof useAccount>['requestReset']>(async () => { throw new Error('Try again.'); });
  mockAccount({ user: accountUser, requestReset });
  renderToStaticMarkup(createElement(ChangePasswordScreen));
  button('Send password change code').press();
  await settlePress();
  expect(push).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});

test('resending a password change code starts a 30-second cooldown', async () => {
  const requestReset = jest.fn<ReturnType<typeof useAccount>['requestReset']>(async () => 'Code sent');
  mockAccount({ user: accountUser, requestReset });
  renderToStaticMarkup(createElement(ConfirmPasswordChangeScreen));
  button('Resend code').press();
  await settlePress();
  expect(requestReset).toHaveBeenCalledWith(accountUser.email);
  expect(mockSetResendSeconds).toHaveBeenCalledWith(30);

  mockResendSeconds = 12;
  renderToStaticMarkup(createElement(ConfirmPasswordChangeScreen));
  expect(button('Resend code (12s)').props.disabled).toBe(true);
});

test('a successful password change resets only the account stack to its main screen', async () => {
  const changePassword = jest.fn<ReturnType<typeof useAccount>['changePassword']>(async () => {});
  mockAccount({ user: accountUser, changePassword });
  const state = jest.spyOn(React, 'useState')
    .mockReturnValueOnce([false, jest.fn()])
    .mockReturnValueOnce(['', jest.fn()])
    .mockReturnValueOnce(['123456', jest.fn()])
    .mockReturnValueOnce(['new-password', jest.fn()]);
  try {
    renderToStaticMarkup(createElement(ConfirmPasswordChangeScreen));
    button('Change password').press();
    await settlePress();
    expect(changePassword).toHaveBeenCalledWith(accountUser.email, '123456', 'new-password');
    expect(dispatch).toHaveBeenCalledWith({
      type: 'RESET', target: accountStack.key, payload: { ...accountStack, index: 0, routes: [index] },
    });
  } finally {
    state.mockRestore();
  }
});
