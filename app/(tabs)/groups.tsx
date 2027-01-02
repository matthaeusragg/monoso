import { AccountButton, AccountText } from '@/components/account/account-page';
import { TagButtonRow } from '@/components/containers/tag-button-row';
import { GroupPage, GroupPanel, useGroupAction, useGroups } from '@/components/groups/group-page';
import { GroupRow, RowBalance, rowDetailText } from '@/components/groups/group-row';
import { ledgerFeedbackRoute } from '@/components/groups/ledger-feedback';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { className } from '@/constants/classNames';
import { ledgerBalances, memberNets } from '@/services/groups/ledger';
import { moneyDisplay } from '@/services/groups/money';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { Text, View } from 'react-native';

export default function GroupsScreen() {
  const router = useRouter();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const groups = useGroups();
  const action = useGroupAction();

  return <GroupPage title="Groups" headingSize="heading1" error={action.error} message={notice}
    leading={<HeaderIconButton label="Account" icon="person.crop.circle" onPress={() => router.push('/account')} />}>
    <TagButtonRow buttons={[
      { label: 'Create group', icon: 'plus', onPress: () => router.push('/group-create') },
      { label: 'Join via link', icon: 'link', onPress: () => router.push('/group-invite') },
    ]} />
    {groups.loaded && groups.groups.length === 0 && <AccountText>{groups.cache.lastSyncedAt
      ? 'You have no groups yet.' : 'Your groups will appear after the first sync.'}</AccountText>}
    {groups.groups.map(group => {
      const activeCount = group.members.filter(member => member.status === 'active').length;
      const membership = `${activeCount} active ${activeCount === 1 ? 'member' : 'members'}`;
      const balances = memberNets(ledgerBalances(group.ledger), group.me);
      const balance = balances[0];
      return <GroupRow key={group.id}
        onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })}>
        <View className="flex-row items-center gap-3">
          <View className="flex-1 gap-1">
            <Text className={className.text.subheading}>{group.name}</Text>
            <Text className={rowDetailText}>{group.leaving ? 'Leaving · Pending sync' : `${membership}${group.pending ? ' · Pending sync' : ''}`}</Text>
          </View>
          {balances.length > 1 ? <RowBalance label="Multiple currencies" />
            : balance ? <RowBalance label={balance.amount < 0n ? 'You owe' : 'You are owed'} amount={balance.amount}
              value={moneyDisplay(balance.amount < 0n ? -balance.amount : balance.amount, balance.currency)} />
              : <RowBalance label="You are settled up" />}
        </View>
      </GroupRow>;
    })}
    {groups.cache.requests.map(request => {
      const withdrawing = groups.cache.queue.some(op => op.kind === 'withdraw' && op.groupId === request.groupId
        && op.inviteId === request.inviteId && (op.requestId === undefined || op.requestId === request.requestId));
      return <GroupRow key={request.inviteId}>
        <Text className={className.text.subheading}>{request.groupName}</Text>
        <AccountText>{withdrawing ? 'Withdrawal pending sync' : `Awaiting approval · ${request.name}`}</AccountText>
        <AccountButton title="Withdraw request" disabled={withdrawing} busy={action.busy} onPress={() =>
          void action.submit(() => groups.enqueue({ kind: 'withdraw', id: randomUUID(), groupId: request.groupId,
            inviteId: request.inviteId, requestId: request.requestId }))} />
      </GroupRow>;
    })}
    {groups.cache.links.filter(link => link.preview?.status !== 'awaiting-approval' && link.preview?.status !== 'member').map(link =>
      <GroupRow key={link.id}>
        <Text className={className.text.subheading}>{link.preview?.status === 'available' ? link.preview.name : 'Saved invitation'}</Text>
        {!link.preview && <AccountText>Waiting for the first preview</AccountText>}
        <AccountButton title="Open invitation" onPress={() => router.push({ pathname: '/group-invite', params: { saved: link.id } })} />
      </GroupRow>,
    )}
    {groups.cache.feedback.map(item => <GroupPanel key={item.id} title="Group change needs attention">
      <AccountText>{item.message}</AccountText>
      {item.draft && <AccountText>Saved input: {item.draft}</AccountText>}
      {item.ledgerDraft && <AccountButton title="Review change" onPress={() => router.push(ledgerFeedbackRoute(item))} />}
      <AccountButton title="Dismiss" busy={action.busy} onPress={() => void action.submit(() => groups.dismissFeedback(item.id))} />
    </GroupPanel>)}
  </GroupPage>;
}
