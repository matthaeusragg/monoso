import { AccountText } from '@/components/account/account-page';
import { groupDate, GroupMissing, GroupPage, GroupPanel, useGroupEntry } from '@/components/groups/group-page';

export default function GroupActivityScreen() {
  const { group } = useGroupEntry();
  if (!group) return <GroupMissing />;
  const activity = [...group.pendingActivity, ...group.activity];
  return <GroupPage title="Activity" subtitle={group.name}>
    {activity.length === 0 && <AccountText>Activity will appear when the group changes.</AccountText>}
    {activity.map(entry => <GroupPanel key={entry.operation + '.' + entry.order} title={entry.actor.name}>
      <AccountText>{entry.order ? groupDate(entry.savedAt) : 'Pending sync'}</AccountText>
      {entry.changes.map((change, index) => <AccountText key={index}>
        {[change.action, change.person?.name, change.detail].filter(Boolean).join(' · ')}
      </AccountText>)}
    </GroupPanel>)}
  </GroupPage>;
}
