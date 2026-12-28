import { AccountButton, AccountText } from '@/components/account/account-page';
import { GroupMissing, GroupNameField, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import InputDialog from '@/components/input-dialogs/input-dialog';
import { className } from '@/constants/classNames';
import { groupName, groupOwner, memberStatus } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';

function AddMemberDialog({ onClose, onSave }: {
  onClose: () => void; onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const { busy, error, submit } = useGroupAction();

  return <InputDialog visible title="Add name-only member"
    onCancel={() => { if (!busy) onClose(); }} submitName="Save"
    onSubmit={() => void submit(async () => {
      await onSave(groupName(name));
      onClose();
    })}>
    <GroupNameField label="Display name" value={name} onChangeText={setName} disabled={busy} />
    {!!error && <AccountText>{error}</AccountText>}
  </InputDialog>;
}

export default function GroupMembersScreen() {
  const { group, groups } = useGroupEntry();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  if (!group) return <GroupMissing />;
  const groupId = group.id;
  const ownerId = groupOwner(group);

  return <GroupPage title="Members" subtitle={group.name}>
    <AccountButton title="Add name-only member" variant="primary" disabled={group.leaving}
      onPress={() => setAdding(true)} />
    {group.members.map(member => <TouchableOpacity key={member.id} accessibilityRole="button"
      className={`${className.card} gap-1 p-4`} onPress={() => router.push({
        pathname: '/group/[id]/member/[memberId]', params: { id: groupId, memberId: member.id },
      })}>
      <Text className={className.text.subheading}>{member.name}</Text>
      <AccountText>{memberStatus(member, ownerId)}</AccountText>
    </TouchableOpacity>)}
    {adding && <AddMemberDialog onClose={() => setAdding(false)}
      onSave={name => groups.enqueue({ kind: 'add-member', id: randomUUID(), groupId, member: { id: randomUUID(), name } })} />}
  </GroupPage>;
}
