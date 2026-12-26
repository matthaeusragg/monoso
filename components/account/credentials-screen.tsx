import { useAccount } from '@/context/account-context';
import { validatePassword } from '@/services/account/api';
import { useIsFocused, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useAccountFlow } from './account-flow';
import { AccountButton, AccountPage, EmailField, PasswordField, useAccountAction, useFinishAccountFlow } from './account-page';

export default function CredentialsScreen({ mode }: { mode: 'sign-up' | 'sign-in' }) {
  const router = useRouter();
  const navigation = useNavigation();
  const account = useAccount();
  const flow = useAccountFlow();
  const { setNotice } = flow;
  const focused = useIsFocused();
  const finish = useFinishAccountFlow();
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useAccountAction();
  const creating = mode === 'sign-up';
  const title = creating ? 'Create account' : 'Sign in';

  // An activation error can leave authenticated credentials awaiting setup on the account screen.
  useEffect(() => {
    if (focused && error && account.pending && !busy) {
      setNotice(error);
      finish();
    }
  }, [focused, error, account.pending, busy, setNotice, finish]);

  function authenticate() {
    flow.setNotice('');
    void submit(async () => {
      try {
        validatePassword(password, creating);
        const credentials = await account.authenticate(mode, flow.email, password);
        flow.setAutoVerify(!!credentials && account.guestHasData && !credentials.user.emailVerified);
      } finally {
        setPassword('');
      }
    }, finish);
  }

  function cancel() {
    flow.setNotice('');
    if (navigation.getState()?.index === 0) finish();
    else router.back();
  }

  return (
    <AccountPage title={title} busy={busy} message={error || flow.notice}>
      <EmailField value={flow.email} onChangeText={flow.setEmail} busy={busy} />
      <PasswordField label="Password" value={password} onChangeText={setPassword} busy={busy} isNew={creating} />
      <AccountButton title={title} variant="primary" onPress={authenticate} busy={busy} />
      {!creating && <AccountButton title="Forgot password?" busy={busy} onPress={() => {
        setPassword('');
        flow.setNotice('');
        router.push('/account/reset-password');
      }} />}
      <AccountButton title="Cancel" onPress={cancel} busy={busy} />
    </AccountPage>
  );
}
