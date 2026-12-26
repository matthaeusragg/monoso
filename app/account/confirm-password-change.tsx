import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, AccountText, CodeField, PasswordField, useAccountAction, useFinishAccountFlow } from '@/components/account/account-page';
import { useAccount } from '@/context/account-context';
import { validatePassword } from '@/services/account/api';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

export default function ConfirmPasswordChangeScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const { setNotice } = flow;
  const finish = useFinishAccountFlow();
  const focused = useIsFocused();
  const { busy, error, submit } = useAccountAction();
  const seconds = flow.resendSeconds;
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const email = account.user?.email;

  useEffect(() => {
    if (focused && !busy && account.closing) {
      setNotice(error);
      finish();
    }
  }, [focused, busy, account.closing, error, finish, setNotice]);

  function changePassword(address: string) {
    void submit(async () => {
      try {
        validatePassword(password, true);
        await account.changePassword(address, code, password);
      } finally {
        setPassword('');
      }
    }, () => {
      flow.setNotice('Password changed. Sign in again with your new password.');
      finish();
    });
  }

  return (
    <AccountPage title="Confirm password change" busy={busy} message={error}>
      <AccountText>Enter the password change code from your email.</AccountText>
      <CodeField value={code} onChangeText={setCode} busy={busy} />
      <PasswordField label="New password" value={password} onChangeText={setPassword} busy={busy} isNew />
      {email && <>
        <AccountButton title="Change password" variant="primary" busy={busy} onPress={() => changePassword(email)} />
        <AccountButton title={seconds ? `Resend code (${seconds}s)` : 'Resend code'}
          disabled={seconds > 0} busy={busy} onPress={() => void submit(async () => {
          await account.requestReset(email);
          setCode('');
          setPassword('');
          flow.setResendSeconds(30);
        })} />
      </>}
      <AccountButton title="Cancel" onPress={() => finish()} busy={busy} />
    </AccountPage>
  );
}
