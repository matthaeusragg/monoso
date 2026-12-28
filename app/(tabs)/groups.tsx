import { AccountButton, AccountText } from '@/components/account/account-page';
import { GroupPage, GroupPanel, useGroupAction, useGroups } from '@/components/groups/group-page';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { className } from '@/constants/classNames';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { Text, TouchableOpacity } from 'react-native';

export default function GroupsScreen() {
  const router = useRouter();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const groups = useGroups();
  const action = useGroupAction();

  return <GroupPage title="Groups" headingSize="heading1" message={action.error || notice}
    leading={<HeaderIconButton label="Account" icon="person.crop.circle" onPress={() => router.push('/account')} />}
    headerActions={<>
      <HeaderIconButton label="Create group" icon="plus" onPress={() => router.push('/group-create')} />
      <HeaderIconButton label="Join via link" icon="link" onPress={() => router.push('/group-invite')} />
    </>}>
    {groups.loaded && groups.groups.length === 0 && <AccountText>{groups.cache.lastSyncedAt
      ? 'You have no groups yet.' : 'Your groups will appear after the first sync.'}</AccountText>}
    {groups.groups.map(group => {
      const activeCount = group.members.filter(member => member.status === 'active').length;
      const membership = `${activeCount} active ${activeCount === 1 ? 'member' : 'members'}`;
      return <TouchableOpacity key={group.id} accessibilityRole="button"
        className={`${className.card} gap-3 p-4`}
        onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })}>
        <Text className={className.text.subheading}>{group.name}</Text>
        <AccountText>{group.leaving ? 'Leaving · Pending sync' : `${membership}${group.pending ? ' · Pending sync' : ''}`}</AccountText>
      </TouchableOpacity>;
    })}
    {groups.cache.requests.map(request => {
      const withdrawing = groups.cache.queue.some(op => op.kind === 'withdraw' && op.groupId === request.groupId
        && op.inviteId === request.inviteId && (op.requestId === undefined || op.requestId === request.requestId));
      return <GroupPanel key={request.inviteId} title={request.groupName}>
        <AccountText>{withdrawing ? 'Withdrawal pending sync' : `Awaiting approval · ${request.name}`}</AccountText>
        <AccountButton title="Withdraw request" disabled={withdrawing} busy={action.busy} onPress={() =>
          void action.submit(() => groups.enqueue({ kind: 'withdraw', id: randomUUID(), groupId: request.groupId,
            inviteId: request.inviteId, requestId: request.requestId }))} />
      </GroupPanel>;
    })}
    {groups.cache.links.filter(link => link.preview?.status !== 'awaiting-approval' && link.preview?.status !== 'member').map(link =>
      <GroupPanel key={link.id} title={link.preview?.status === 'available' ? link.preview.name : 'Saved invitation'}>
        {!link.preview && <AccountText>Waiting for the first preview</AccountText>}
        <AccountButton title="Open invitation" onPress={() => router.push({ pathname: '/group-invite', params: { saved: link.id } })} />
      </GroupPanel>,
    )}
    {groups.cache.feedback.map(item => <GroupPanel key={item.id} title="Group change needs attention">
      <AccountText>{item.message}</AccountText>
      {item.draft && <AccountText>Saved input: {item.draft}</AccountText>}
      <AccountButton title="Dismiss" busy={action.busy} onPress={() => void action.submit(() => groups.dismissFeedback(item.id))} />
    </GroupPanel>)}
  </GroupPage>;
}
