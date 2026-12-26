import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, AccountText, CodeField, EmailField, PasswordField, useAccountAction, useFinishAccountFlow } from '@/components/account/account-page';
import { useAccount } from '@/context/account-context';
import { recoveryMessage, validatePassword } from '@/services/account/api';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function ConfirmResetScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const router = useRouter();
  const finish = useFinishAccountFlow();
  const { busy, error, submit } = useAccountAction();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');

  function reset() {
    void submit(async () => {
      try {
        validatePassword(password, true);
        await account.reset(flow.email, code, password);
      } finally {
        setPassword('');
      }
    }, () => {
      flow.setNotice('Password updated. Sign in with your new password.');
      finish('sign-in');
    });
  }

  return (
    <AccountPage title="Set a new password" busy={busy} message={error}>
      <AccountText>{recoveryMessage}</AccountText>
      <EmailField value={flow.email} onChangeText={flow.setEmail} busy={busy} readOnly />
      <CodeField value={code} onChangeText={setCode} busy={busy} />
      <PasswordField label="New password" value={password} onChangeText={setPassword} busy={busy} isNew />
      <AccountButton title="Set new password" variant="primary" onPress={reset} busy={busy} />
      <AccountButton title="Resend code" busy={busy} onPress={() => void submit(async () => {
        await account.requestReset(flow.email);
        setCode('');
        setPassword('');
      })} />
      <AccountButton title="Change email" onPress={() => router.back()} busy={busy} />
      <AccountButton title="Cancel" onPress={() => finish()} busy={busy} />
    </AccountPage>
  );
}
