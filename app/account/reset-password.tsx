import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, EmailField, useAccountAction, useFinishAccountFlow } from '@/components/account/account-page';
import { useAccount } from '@/context/account-context';
import { useRouter } from 'expo-router';

export default function ResetPasswordScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const router = useRouter();
  const finish = useFinishAccountFlow();
  const { busy, error, submit } = useAccountAction();

  return (
    <AccountPage title="Reset password" busy={busy} message={error}>
      <EmailField value={flow.email} onChangeText={flow.setEmail} busy={busy} forResetRequest />
      <AccountButton title="Send reset code" variant="primary" busy={busy}
        onPress={() => void submit(() => account.requestReset(flow.email), () => router.push('/account/confirm-reset'))} />
      <AccountButton title="Cancel" onPress={() => finish()} busy={busy} />
    </AccountPage>
  );
}
