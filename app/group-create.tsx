import { AccountButton, AccountText } from '@/components/account/account-page';
import { GroupNameField, GroupPage, useGroupAction } from '@/components/groups/group-page';
import { useAccount } from '@/context/account-context';
import { groupName } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function CreateGroupScreen() {
  const account = useAccount();
  const router = useRouter();
  const { busy, error, submit } = useGroupAction();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const verified = !!account.user?.emailVerified;

  function create() {
    void submit(async () => {
      const groupId = randomUUID();
      await account.groups.enqueue({
        kind: 'create', id: randomUUID(), groupId, name: groupName(name),
        member: { id: randomUUID(), name: groupName(displayName) },
      });
      router.replace({ pathname: '/group/[id]', params: { id: groupId } });
    });
  }

  return <GroupPage title="Create group" message={error}>
    {account.enabled && account.ready && (verified ? <>
      <GroupNameField label="Group name" value={name} onChangeText={setName} disabled={busy} />
      <GroupNameField label="Your display name" value={displayName} onChangeText={setDisplayName} disabled={busy} />
      <AccountButton title="Create group" variant="primary" disabled={!account.groups.loaded} busy={busy} onPress={create} />
    </> : <>
      <AccountText>Sign in and confirm your email to create a group.</AccountText>
      <AccountButton title={account.user ? 'Confirm email' : 'Continue to Account'} variant="primary"
        onPress={() => router.push({ pathname: '/account', params: { returnTo: 'group-create' } })} />
    </>)}
  </GroupPage>;
}
