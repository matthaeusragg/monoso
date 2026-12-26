import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, AccountText, useAccountAction, useFinishAccountFlow } from '@/components/account/account-page';
import { useAccount } from '@/context/account-context';
import { useRouter } from 'expo-router';

export default function ChangePasswordScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const router = useRouter();
  const finish = useFinishAccountFlow();
  const { busy, error, submit } = useAccountAction();
  const email = account.user?.email;

  return (
    <AccountPage title="Change password" busy={busy} message={error}>
      {email && <>
        <AccountText>{`We’ll send a password change code to ${email}.`}</AccountText>
        <AccountButton title="Send password change code" variant="primary" busy={busy}
          onPress={() => void submit(() => account.requestReset(email), () => {
            flow.setResendSeconds(30);
            router.push('/account/confirm-password-change');
          })} />
      </>}
      <AccountButton title="Cancel" onPress={() => finish()} busy={busy} />
    </AccountPage>
  );
}
