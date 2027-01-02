import { useAccountFlow } from '@/components/account/account-flow';
import { AccountButton, AccountPage, AccountText, useAccountAction } from '@/components/account/account-page';
import { className } from '@/constants/classNames';
import { useAccount } from '@/context/account-context';
import { useIsFocused, useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { Alert, Text, View } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';

const syncDate = (time?: number) => time === undefined ? 'None yet' : new Date(time).toLocaleString();

export default function AccountScreen() {
  const account = useAccount();
  const flow = useAccountFlow();
  const router = useRouter();
  const focused = useIsFocused();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const { busy, error, submit } = useAccountAction();
  const needsVerification = !!account.pending && account.guestHasData && !account.pending.emailVerified;

  function startVerification() {
    void submit(async () => {
      if (!flow.resendSeconds && await account.sendVerification()) flow.setResendSeconds(30);
    }, () => router.push('/account/verify-email'));
  }

  const sendInitialVerification = useEffectEvent(() => {
    flow.setAutoVerify(false);
    startVerification();
  });

  useEffect(() => {
    if (focused && !busy && flow.autoVerify && needsVerification && !account.inactiveChanges) sendInitialVerification();
  }, [focused, busy, flow.autoVerify, needsVerification, account.inactiveChanges]);

  useEffect(() => {
    if (focused && !busy && returnTo === 'group-create' && account.user?.emailVerified) router.dismissTo('/group-create');
  }, [focused, busy, returnTo, account.user?.emailVerified, router]);

  function clearSetup() {
    flow.setAutoVerify(false);
    flow.setResendSeconds(0);
    flow.setNotice('');
  }

  usePreventRemove(!!account.pending, ({ repeat }) => {
    if (busy) return;
    Alert.alert('Cancel account setup?', 'Your guest data will stay on this device.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Cancel setup', onPress: () => {
        clearSetup();
        void account.cancel().then(repeat);
      } },
    ]);
  });

  function cancelSetup() {
    clearSetup();
    void submit(account.cancel);
  }

  function finishSetup(choice: 'none' | 'import' | 'discard') {
    void submit(() => account.finish(choice), clearSetup);
  }

  function completeSignOut(discard: boolean) {
    void submit(() => account.signOut(discard), clearSetup);
  }

  function signOut() {
    if (!account.dirty) {
      completeSignOut(false);
      return;
    }
    Alert.alert('Discard unsynced changes?', 'Signing out will permanently remove any changes that are still waiting to sync.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sync changes', onPress: () => account.sync ? account.sync.syncNow() : account.groups.refresh() },
      { text: 'Discard and sign out', style: 'destructive', onPress: () => completeSignOut(true) },
    ]);
  }

  const cancel = <AccountButton title="Cancel" onPress={cancelSetup} busy={busy} />;
  let title = 'Account';
  let content;

  if (account.closing) {
    title = 'Clear device data';
    content = <AccountButton title="Finish clearing device data" variant="primary" busy={busy}
      onPress={() => void submit(() => account.deletionPending ? account.deleteAccount() : account.signOut(true), clearSetup)} />;
  } else if (account.deletionPending) {
    title = 'Account deletion pending';
    content = <>
      <AccountText>Account deletion is pending. Reconnect and check the request to finish clearing data on this device.</AccountText>
      <AccountButton title="Check deletion status" variant="primary" busy={busy}
        onPress={() => void submit(() => account.deleteAccount(), clearSetup)} />
    </>;
  } else if (account.pending && account.inactiveChanges) {
    title = 'Unsynced account changes';
    content = <>
      <AccountText>Another account has unsynced changes on this device. Sign in to that account to keep using its local data, or discard those changes before continuing.</AccountText>
      <AccountButton title="Discard previous account changes" busy={busy} onPress={() => Alert.alert('Discard unsynced changes?',
        'This permanently removes the previous account’s changes from this device.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Discard changes', style: 'destructive', onPress: () => void submit(account.discardInactiveChanges) },
        ])} />
      {cancel}
    </>;
  } else if (account.pending && needsVerification) {
    title = 'Confirm your email';
    content = <>
      <AccountText>{`Confirm ${account.pending.email} to access cloud expense data.`}</AccountText>
      <AccountButton title={flow.resendSeconds ? 'Enter confirmation code' : 'Send confirmation code'}
        variant="primary" onPress={startVerification} busy={busy} />
      {cancel}
    </>;
  } else if (account.pending && account.guestHasData) {
    title = 'Choose what to do with guest data';
    content = <>
      <AccountText>{`Before continuing to ${account.pending.email}, choose what to do with the guest data on this device.`}</AccountText>
      <AccountButton title="Sync guest data to this account" variant="primary" busy={busy} onPress={() => finishSetup('import')} />
      <AccountButton title="Permanently delete guest data" busy={busy} onPress={() => Alert.alert('Permanently delete guest data?',
        'Guest transactions, categories and settings will be cleared from this device. This cannot be undone.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete guest data', style: 'destructive', onPress: () => finishSetup('discard') },
        ])} />
      {cancel}
    </>;
  } else if (account.pending) {
    title = 'Finish signing in';
    content = <>
      <AccountText>Your sign-in is ready to finish.</AccountText>
      <AccountButton title="Continue" variant="primary" busy={busy} onPress={() => finishSetup('none')} />
      {cancel}
    </>;
  } else if (account.user) {
    content = <>
      <Text className={className.text.subheading}>{account.user.email}</Text>
      {!account.user.emailVerified && <>
        <AccountText>Confirm your email to access cloud expense data.</AccountText>
        <AccountButton title="Confirm email" variant="primary" onPress={startVerification} busy={busy} />
      </>}
      {account.sync ? <View className="gap-1">
        <Text className={className.text.note}>Last sync: {syncDate(account.sync.lastSyncedAt)}</Text>
        {account.sync.allSynced ? <AccountText>All changes are synced to the cloud.</AccountText> : <>
          {account.dirty && <AccountText>You have unsynced changes saved on this device.</AccountText>}
          <Text className={className.text.note}>Last attempt: {syncDate(account.sync.lastAttemptAt)}</Text>
          <Text className={className.text.note}>Next attempt: {account.sync.nextAttemptAt !== undefined
            ? syncDate(account.sync.nextAttemptAt)
            : account.sync.syncing ? 'After this sync finishes' : 'When sync resumes'}</Text>
        </>}
        <TouchableOpacity accessibilityRole="button" disabled={busy || account.sync.syncing}
          className={`self-start min-h-11 justify-center rounded px-2 ${busy || account.sync.syncing ? className.surface.inset : className.surface.press}`} onPress={account.sync.syncNow}>
          <Text className={`text-sm font-semibold ${busy || account.sync.syncing ? className.text.disabled : 'text-light-content-accent dark:text-dark-content-accent'}`}>
            {account.sync.syncing ? 'Syncing…' : 'Sync now'}
          </Text>
        </TouchableOpacity>
      </View> : account.dirty && <>
        <AccountText>You have unsynced changes saved on this device.</AccountText>
        <AccountButton title="Sync now" disabled={account.groups.syncing} onPress={account.groups.refresh} />
      </>}
      <AccountButton title="Change password" onPress={() => router.push('/account/change-password')} busy={busy} />
      <AccountButton title="Sign out" variant="destructive" onPress={signOut} busy={busy} />
      <AccountButton title="Delete account" variant="destructive" onPress={() => router.push('/account/delete-account')} busy={busy} />
    </>;
  } else {
    content = <>
      <AccountText>Use an optional account to sync your expense data across devices.</AccountText>
      <AccountButton title="Sign in" variant="primary" onPress={() => {
        flow.setNotice('');
        router.push('/account/sign-in');
      }} busy={busy} />
      <AccountButton title="Create account" onPress={() => {
        flow.setNotice('');
        router.push('/account/create-account');
      }} busy={busy} />
    </>;
  }

  return <AccountPage title={title} busy={busy} error={error} message={flow.notice}>{content}</AccountPage>;
}
