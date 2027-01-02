import { AccountText } from '@/components/account/account-page';
import { GroupMissing, GroupNameField, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow, RowChevron, rowDetailText } from '@/components/groups/group-row';
import { FloatingActionButton } from '@/components/navigation/floating-action-button';
import InputDialog from '@/components/input-dialogs/input-dialog';
import { className } from '@/constants/classNames';
import { groupName, groupOwner, memberStatus } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

function AddMemberDialog({ onClose, onSave }: {
  onClose: () => void; onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const { busy, error, submit } = useGroupAction();

  return <InputDialog visible title="Add member"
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

  return <GroupPage title="Members" subtitle={group.name} floatingAction={
    <FloatingActionButton label="Add member" disabled={group.leaving} onPress={() => setAdding(true)} />
  }>
    {group.members.map(member => <GroupRow key={member.id} onPress={() => router.push({
        pathname: '/group/[id]/member/[memberId]', params: { id: groupId, memberId: member.id },
      })}>
      <View className="flex-row items-center gap-2">
        <View className="flex-1 gap-1">
          <Text className={className.text.subheading}>{member.name}{member.id === group.me ? ' (you)' : ''}</Text>
          <Text className={rowDetailText}>{memberStatus(member, ownerId)}</Text>
        </View>
        <RowChevron />
      </View>
    </GroupRow>)}
    {adding && <AddMemberDialog onClose={() => setAdding(false)}
      onSave={name => groups.enqueue({ kind: 'add-member', id: randomUUID(), groupId, member: { id: randomUUID(), name } })} />}
  </GroupPage>;
}
