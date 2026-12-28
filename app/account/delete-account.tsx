import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, AccountText, PasswordField, useAccountAction, useFinishAccountFlow } from '@/components/account/account-page';
import { useAccount } from '@/context/account-context';
import { AccountApiError, validatePassword } from '@/services/account/api';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

export default function DeleteAccountScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const { setNotice } = flow;
  const finish = useFinishAccountFlow();
  const focused = useIsFocused();
  const { busy, error, submit } = useAccountAction();
  const [password, setPassword] = useState('');
  const [closureRequired, setClosureRequired] = useState(false);
  const willCloseGroups = closureRequired || account.groups.cache.groups.some(group =>
    group.members.filter(member => member.status === 'active').length === 1);

  useEffect(() => {
    if (focused && !busy && (account.deletionPending || account.closing)) {
      setNotice(error);
      finish();
    }
  }, [focused, busy, account.deletionPending, account.closing, error, finish, setNotice]);

  function deleteAccount() {
    void submit(async () => {
      try {
        validatePassword(password);
        await account.deleteAccount(password, willCloseGroups);
      } catch (issue) {
        if (issue instanceof AccountApiError && issue.code === 'group-closure') setClosureRequired(true);
        throw issue;
      } finally {
        setPassword('');
      }
    }, () => {
      flow.setResendSeconds(0);
      finish();
    });
  }

  return (
    <AccountPage title="Delete account" busy={busy} message={error}>
      <AccountText>This permanently deletes your monoso account, uploaded expense data, and any pending account changes on this device. Enter your password to confirm.</AccountText>
      {willCloseGroups && <AccountText>Any group where you are the last active member will close. Its activity, open invitations, and join requests will be retired.</AccountText>}
      <PasswordField label="Current password" value={password} onChangeText={setPassword} busy={busy} />
      <AccountButton title={willCloseGroups ? 'Delete account and close groups' : 'Permanently delete account'}
        variant="destructive" onPress={deleteAccount} disabled={!account.user} busy={busy} />
      <AccountButton title="Cancel" onPress={() => finish()} busy={busy} />
    </AccountPage>
  );
}
