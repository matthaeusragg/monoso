import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, AccountText, CodeField, useAccountAction, useFinishAccountFlow } from '@/components/account/account-page';
import { useAccount } from '@/context/account-context';
import { useState } from 'react';

export default function VerifyEmailScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const finish = useFinishAccountFlow();
  const { busy, error, submit } = useAccountAction();
  const [code, setCode] = useState('');
  const email = (account.pending ?? account.user)?.email;
  const seconds = flow.resendSeconds;

  function finishVerification() {
    flow.setResendSeconds(0);
    flow.setNotice('');
    finish();
  }

  function cancel() {
    if (account.pending) void submit(account.cancel, finishVerification);
    else finish();
  }

  return (
    <AccountPage title="Enter confirmation code" busy={busy} message={error}>
      {email && <>
        <AccountText>{`Confirm ${email} to access cloud expense data. Use the code from the latest confirmation email.`}</AccountText>
        <CodeField value={code} onChangeText={setCode} busy={busy} />
        <AccountButton title="Confirm email" variant="primary" busy={busy}
          onPress={() => void submit(() => account.verify(code), finishVerification)} />
        <AccountButton title={seconds ? `Resend confirmation code (${seconds}s)` : 'Resend confirmation code'}
          disabled={seconds > 0} busy={busy} onPress={() => void submit(async () => {
            if (await account.sendVerification()) {
              setCode('');
              flow.setResendSeconds(30);
            }
          })} />
      </>}
      <AccountButton title="Cancel" onPress={cancel} busy={busy} />
    </AccountPage>
  );
}
