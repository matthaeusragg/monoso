import { AccountButton } from '@/components/account/account-page';
import CustomTextInput from '@/components/elements/custom-text-input';
import StyledPicker from '@/components/elements/styled-picker';
import { confirmGroupChange, GroupMissing, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { className } from '@/constants/classNames';
import { groupName, groupNameLimit, groupOwner } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useState } from 'react';
import { Text, View } from 'react-native';

export default function GroupSettingsScreen() {
  const { group, groups } = useGroupEntry();
  const { busy, error, submit } = useGroupAction();
  const [name, setName] = useState<string>();
  if (!group) return <GroupMissing />;
  const groupId = group.id;
  const currentName = group.name;
  const last = group.members.filter(member => member.status === 'active').length === 1;
  const disabled = busy || group.leaving;
  const transferNotice = groupOwner(group) === group.me ? ' Ownership passes to another active member.' : '';

  async function saveName() {
    return submit(async () => {
      const nextName = groupName(name ?? currentName);
      if (nextName !== currentName) await groups.enqueue({ kind: 'rename-group', id: randomUUID(), groupId, name: nextName });
      setName(undefined);
    });
  }

  return <GroupPage title="Settings" message={error}>
    <View>
      <Text className={className.text.subheading}>Group name</Text>
      <CustomTextInput accessibilityLabel="Group name" value={name ?? group.name} onChangeText={setName}
        editable={!disabled} maxLength={groupNameLimit} onConfirm={saveName} />
    </View>
    <View>
      <Text className={className.text.subheading}>Who can join</Text>
      <StyledPicker accessibilityLabel="Who can join" enabled={!disabled}
        selectedValue={group.requireApproval ? 'approval' : 'anyone'} onValueChange={value => {
          if (disabled || (value !== 'approval' && value !== 'anyone')) return;
          const required = value === 'approval';
          if (required !== group.requireApproval) {
            void submit(() => groups.enqueue({ kind: 'set-approval', id: randomUUID(), groupId, required }));
          }
        }}>
        <StyledPicker.Item label="Anyone with an invite can join" value="anyone" />
        <StyledPicker.Item label="Require approval" value="approval" />
      </StyledPicker>
    </View>
    <AccountButton title={group.leaving ? 'Leaving · Pending sync' : 'Leave group'} variant="destructive" disabled={disabled}
      onPress={() => confirmGroupChange('Leave this group?', last
        ? 'You are the last active member. Leaving will close the group and retire its activity, invitations, and requests.'
        : `Links you issued will be revoked and their pending requests canceled.${transferNotice} If you are the last active member when this syncs, the group will close.`,
      'Leave group', () => void submit(() => groups.enqueue({ kind: 'leave', id: randomUUID(), groupId })))} />
  </GroupPage>;
}
