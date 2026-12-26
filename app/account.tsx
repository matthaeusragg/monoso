import StandardScreen from '@/components/screens/standard-screen';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import colors from '@/constants/nativewindColors';
import { useAccount } from '@/context/account-context';
import { validatePassword } from '@/services/account/api';
import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Form = 'menu' | 'sign-up' | 'sign-in' | 'request-reset' | 'reset' | 'change-password' | 'verify' | 'delete';

export default function AccountScreen() {
  const account = useAccount();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [form, setForm] = useState<Form>('menu');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [passwordCodeSent, setPasswordCodeSent] = useState(false);
  const resendCooldownActive = resendSeconds > 0;

  useEffect(() => {
    if (!resendCooldownActive) return;
    const timer = setInterval(() => setResendSeconds(seconds => {
      return seconds <= 1 ? 0 : seconds - 1;
    }), 1000);
    return () => clearInterval(timer);
  }, [resendCooldownActive]);

  usePreventRemove(account.busy || !!account.pending, ({ repeat }) => {
    if (account.busy) return;
    Alert.alert('Cancel account setup?', 'Your guest data will stay on this device.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Cancel setup', onPress: () => {
        void account.cancel().then(repeat);
      } },
    ]);
  });

  function changeForm(next: Form) {
    setPassword('');
    setShowPassword(false);
    setCode('');
    setPasswordCodeSent(false);
    setError('');
    setMessage('');
    setForm(next);
  }

  async function submit(action: () => Promise<unknown>) {
    setError('');
    setMessage('');
    try {
      await action();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Something went wrong. Try again.');
    } finally {
      setPassword('');
    }
  }

  function button(label: string, action: () => void, primary = false, disabled = false) {
    return (
      <TouchableOpacity disabled={account.busy || disabled} accessibilityRole="button"
        className={`${primary ? className.button.primary : className.button.secondary}${disabled ? ' opacity-50' : ''}`} onPress={action}>
        <Text className={primary ? className.text.onAccent : className.text.strong2}>{label}</Text>
      </TouchableOpacity>
    );
  }

  const paragraph = (value: string) => <Text className={className.text.paragraph}>{value}</Text>;
  const emailField = <TextInput className={className.input.textinput} accessibilityLabel="Email address"
    placeholder="Email address" inputMode="email" autoCapitalize="none"
    autoComplete={form === 'request-reset' ? 'email' : 'username'} importantForAutofill="yes"
    editable={!account.busy && form !== 'reset'} value={email} onChangeText={setEmail} />;
  const passwordField = (label: string, isNew = false) => (
    <View className="relative justify-center">
      <TextInput className={`${className.input.textinput} pr-14`} accessibilityLabel={label} placeholder={label}
        autoCapitalize="none" autoCorrect={false} secureTextEntry={!showPassword}
        autoComplete={isNew ? 'new-password' : 'current-password'} importantForAutofill="yes"
        editable={!account.busy} value={password} onChangeText={setPassword} />
      <TouchableOpacity className={`${className.button.icon} absolute right-0`} accessibilityRole="button"
        accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} disabled={account.busy}
        onPress={() => setShowPassword(visible => !visible)}>
        <IconSymbol name={showPassword ? 'eye.slash' : 'eye'} color={colors[scheme].content.primary} />
      </TouchableOpacity>
    </View>
  );
  const codeField = <TextInput className={className.input.textinput} accessibilityLabel="Six-digit code"
    placeholder="Six-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
    editable={!account.busy} value={code} onChangeText={setCode} />;

  async function sendVerificationCode() {
    if (resendSeconds > 0) return;
    if (await account.sendVerification()) {
      setCode('');
      setResendSeconds(30);
      setMessage('Check your email and use the code from the latest confirmation email.');
    }
  }

  function beginVerification() {
    changeForm('verify');
    void submit(sendVerificationCode);
  }

  function signOut() {
    if (!account.dirty) {
      void submit(() => account.signOut(false));
      return;
    }
    Alert.alert('Discard unsynced changes?', 'Changes made after the last account download are saved only on this device. Signing out will permanently discard them.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard and sign out', style: 'destructive', onPress: () => void submit(() => account.signOut(true)) },
    ]);
  }

  function renderForm() {
    if (!account.ready) return <ActivityIndicator accessibilityLabel="Loading account" />;
    if (!account.enabled) return paragraph('Accounts are available in configured iOS and Android builds. You can continue using monoso as a guest.');
    if (account.closing) {
      return button('Finish clearing device data', () => void submit(() => account.deletionPending
        ? account.deleteAccount() : account.signOut(true)), true);
    }
    if (account.deletionPending) {
      return <>
        {paragraph('Account deletion is pending. Reconnect and check the request to finish clearing data on this device.')}
        {button('Check deletion status', () => void submit(async () => {
          await account.deleteAccount();
          changeForm('menu');
        }), true)}
      </>;
    }
    if (form === 'verify' && (account.user || account.pending)) {
      const secondsLeft = resendSeconds;
      return <>
        {paragraph(`Confirm ${(account.pending ?? account.user)?.email} to access cloud expense data.`)}
        {button(secondsLeft ? `Resend confirmation code (${secondsLeft}s)` : 'Resend confirmation code',
          () => void submit(sendVerificationCode), false, secondsLeft > 0)}
        {codeField}
        {button('Confirm email', () => void submit(async () => {
          await account.verify(code);
          changeForm('menu');
        }), true)}
        {button('Cancel', () => {
          changeForm('menu');
          if (account.pending) void account.cancel();
        })}
      </>;
    }
    if (account.pending) {
      if (account.inactiveChanges) {
        return <>
          {paragraph('Another account has unsynced changes on this device. Sign in to that account to keep using its local data, or discard those changes before continuing.')}
          {button('Discard previous account changes', () => Alert.alert('Discard unsynced changes?',
            'This permanently removes the previous account’s changes from this device.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Discard changes', style: 'destructive', onPress: () => void submit(account.discardInactiveChanges) },
            ]))}
          {button('Cancel', () => void account.cancel())}
        </>;
      }
      if (!account.guestHasData) {
        return <>
          {paragraph('Your sign-in is ready to finish.')}
          {button('Continue', () => void submit(() => account.finish('none')), true)}
          {button('Cancel', () => void account.cancel())}
        </>;
      }
      return <>
        {paragraph(`Before continuing to ${account.pending.email}, choose what to do with the guest data on this device.`)}
        {button('Sync guest data to this account', () => {
          if (account.pending?.emailVerified) void submit(() => account.finish('import'));
          else beginVerification();
        }, true)}
        {button('Permanently delete guest data', () => Alert.alert('Permanently delete guest data?',
          'Guest transactions, categories and settings will be cleared from this device. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete guest data', style: 'destructive', onPress: () => void submit(() => account.finish('discard')) },
          ]))}
        {button('Cancel', () => {
          changeForm('menu');
          void account.cancel();
        })}
      </>;
    }
    if (account.user) {
      if (form === 'change-password') {
        async function sendCode() {
          const response = await account.requestReset(account.user!.email);
          setPasswordCodeSent(true);
          setMessage(response ?? '');
        }
        return <>
          {paragraph(`We’ll send a password change code to ${account.user.email}.`)}
          {!passwordCodeSent && button('Send password change code', () => void submit(sendCode), true)}
          {passwordCodeSent && <>{codeField}{passwordField('New password', true)}
            {button('Change password', () => void submit(async () => {
              validatePassword(password, true);
              await account.changePassword(account.user!.email, code, password);
              changeForm('menu');
              setMessage('Password changed. Sign in again with your new password.');
            }), true)}
            {button('Resend code', () => void submit(sendCode))}
          </>}
          {button('Cancel', () => changeForm('menu'))}
        </>;
      }
      if (form === 'delete') {
        return <>
          {paragraph('This permanently deletes your monoso account, uploaded expense data, and any pending account changes on this device. Enter your password to confirm.')}
          {passwordField('Current password')}
          {button('Permanently delete account', () => void submit(async () => {
            validatePassword(password);
            await account.deleteAccount(password);
            changeForm('menu');
          }))}
          {button('Cancel', () => changeForm('menu'))}
        </>;
      }
      return <>
        <Text className={className.text.subheading}>{account.user.email}</Text>
        {!account.user.emailVerified && <>
          {paragraph('Confirm your email to access cloud expense data.')}
          {button('Confirm email', beginVerification, true)}
        </>}
        {account.dirty && paragraph('You have unsynced changes saved on this device.')}
        {button('Change password', () => { setCode(''); changeForm('change-password'); })}
        {button('Sign out', signOut)}
        {button('Delete account', () => changeForm('delete'))}
      </>;
    }

    if (form === 'sign-in' || form === 'sign-up') {
      const mode = form;
      const creating = mode === 'sign-up';
      const label = creating ? 'Create account' : 'Sign in';
      return <>
        <Text className={className.text.heading3}>{label}</Text>
        {emailField}
        {passwordField('Password', creating)}
        {button(label, () => void submit(async () => {
          validatePassword(password, creating);
          const credentials = await account.authenticate(mode, email, password);
          if (account.guestHasData && credentials && !credentials.user.emailVerified) {
            beginVerification();
            return;
          }
          changeForm('menu');
        }), true)}
        {!creating && button('Forgot password?', () => changeForm('request-reset'))}
        {button('Cancel', () => changeForm('menu'))}
      </>;
    }
    if (form === 'request-reset' || form === 'reset') {
      async function sendCode() {
        const response = await account.requestReset(email);
        changeForm('reset');
        setMessage(response ?? '');
      }
      return <>
        <Text className={className.text.heading3}>Reset password</Text>
        {emailField}
        {form === 'request-reset' ? button('Send reset code', () => void submit(sendCode), true) : <>
          {codeField}
          {passwordField('New password', true)}
          {button('Set new password', () => void submit(async () => {
            validatePassword(password, true);
            await account.reset(email, code, password);
            changeForm('sign-in');
            setMessage('Password updated. Sign in with your new password.');
          }), true)}
          {button('Resend code', () => void submit(sendCode))}
          {button('Change email', () => changeForm('request-reset'))}
        </>}
        {button('Cancel', () => changeForm('menu'))}
      </>;
    }
    return <>
      {paragraph('Use an optional account to keep a copy of your guest expense data.')}
      {button('Sign in', () => changeForm('sign-in'), true)}
      {button('Create account', () => changeForm('sign-up'))}
    </>;
  }

  return (
    <StandardScreen title="Account" leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={() => router.back()} />}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}>
        <View className="gap-3">
          {renderForm()}
          {account.busy && <ActivityIndicator accessibilityLabel="Working" />}
          {!!(error || message || account.notice) && <Text accessibilityLiveRegion="polite" className={className.text.paragraph}>
            {error || message || account.notice}
          </Text>}
        </View>
      </ScrollView>
    </StandardScreen>
  );
}
