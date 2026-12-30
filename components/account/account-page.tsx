import { useAppTheme } from '@/hooks/use-app-theme';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import StandardScreen from '@/components/screens/standard-screen';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { className } from '@/constants/classNames';
import { useAccount } from '@/context/account-context';
import { useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useAccountAction() {
  const account = useAccount();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const allowRemoval = usePreventRemove(submitting);

  async function submit(action: () => Promise<unknown>, onSuccess?: () => void) {
    if (inFlight.current || account.busy) return;
    inFlight.current = true;
    setSubmitting(true);
    setError('');
    try {
      await action();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Something went wrong. Try again.');
      return;
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
    if (onSuccess) {
      // The completed request can now dismiss this screen, even before React commits the busy state.
      allowRemoval();
      onSuccess();
    }
  }

  return { busy: account.busy || submitting, error, submit };
}

export function useFinishAccountFlow() {
  const navigation = useNavigation();

  return useCallback((screen: 'index' | 'sign-in' = 'index') => {
    const state = navigation.getState();
    if (!state) return;
    const route = state.routes.find(entry => entry.name === screen) ?? { name: screen };
    // Reset only the account navigator so Back can return to the tab that opened it.
    navigation.dispatch({
      type: 'RESET',
      target: state.key,
      payload: { ...state, index: 0, routes: [route] },
    });
  }, [navigation]);
}

export function AccountPage({
  title, children, busy = false, message, error,
}: {
  title: string; children?: ReactNode; busy?: boolean; message?: string; error?: string;
}) {
  const router = useRouter();
  const account = useAccount();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  function goBack() {
    if (busy) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <StandardScreen title={title} leading={<HeaderIconButton label="Back" icon="arrow.left" onPress={goBack} />}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 25 }}>
        <View className="gap-3">
          {!account.ready ? <ActivityIndicator color={theme.content.accent} accessibilityLabel="Loading account" />
            : !account.enabled ? <AccountText>Accounts are available in configured iOS and Android builds. You can continue using monoso as a guest.</AccountText>
            : children}
          {busy && <ActivityIndicator color={theme.content.accent} accessibilityLabel="Working" />}
          {!!(error || message || account.notice) && <Text accessibilityLiveRegion="polite" className={error ? className.text.error : className.text.paragraph}>
            {error || message || account.notice}
          </Text>}
        </View>
      </ScrollView>
    </StandardScreen>
  );
}

export function AccountText({ children }: { children: ReactNode }) {
  return <Text className={className.text.paragraph}>{children}</Text>;
}

const buttonText = {
  primary: className.text.onAccent,
  secondary: className.text.strong2,
  destructive: className.text.destructive,
};

export function AccountButton({
  title, onPress, variant = 'secondary', disabled = false, busy = false,
}: {
  title: string; onPress: () => void; variant?: keyof typeof buttonText; disabled?: boolean; busy?: boolean;
}) {
  const unavailable = busy || disabled;
  return (
    <TouchableOpacity disabled={unavailable} accessibilityRole="button" accessibilityState={{ disabled: unavailable }}
      className={className.button[unavailable ? "disabled" : variant]} onPress={onPress}>
      <Text className={unavailable ? `text-lg font-semibold ${className.text.disabled}` : buttonText[variant]}>{title}</Text>
    </TouchableOpacity>
  );
}

type FieldProps = { value: string; onChangeText: (value: string) => void; busy: boolean };

export function EmailField({ value, onChangeText, busy, readOnly = false, forResetRequest = false }:
  FieldProps & { readOnly?: boolean; forResetRequest?: boolean }) {
  return <TextInput className={className.input.textinput} accessibilityLabel="Email address"
    placeholder="Email address" inputMode="email" autoCapitalize="none"
    autoComplete={forResetRequest ? 'email' : 'username'} importantForAutofill="yes"
    editable={!busy && !readOnly} value={value} onChangeText={onChangeText} />;
}

export function PasswordField({ label, value, onChangeText, busy, isNew = false }:
  FieldProps & { label: string; isNew?: boolean }) {
  const [visible, setVisible] = useState(false);
  const themeColors = useAppTheme();

  return (
    <View className="relative justify-center">
      <TextInput className={`${className.input.textinput} pr-14`} accessibilityLabel={label} placeholder={label}
        autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible}
        autoComplete={isNew ? 'new-password' : 'current-password'} importantForAutofill="yes"
        editable={!busy} value={value} onChangeText={onChangeText} />
      <TouchableOpacity className={`${className.button.icon} absolute right-0`} accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide password' : 'Show password'} disabled={busy}
        onPress={() => setVisible(previous => !previous)}>
        <IconSymbol name={visible ? 'eye.slash' : 'eye'} color={themeColors.content.primary} />
      </TouchableOpacity>
    </View>
  );
}

export function CodeField({ value, onChangeText, busy }: FieldProps) {
  return <TextInput className={className.input.textinput} accessibilityLabel="Six-digit code"
    placeholder="Six-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
    editable={!busy} value={value} onChangeText={onChangeText} />;
}
