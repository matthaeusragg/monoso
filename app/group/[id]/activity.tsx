import { AccountText } from '@/components/account/account-page';
import { groupDate, GroupMissing, GroupPage, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow, rowDetailText } from '@/components/groups/group-row';
import { className } from '@/constants/classNames';
import { Text, View } from 'react-native';

export default function GroupActivityScreen() {
  const { group } = useGroupEntry();
  if (!group) return <GroupMissing />;
  const activity = [...group.pendingActivity, ...group.activity];
  return <GroupPage title="Activity" subtitle={group.name}>
    {activity.length === 0 && <AccountText>Activity will appear when the group changes.</AccountText>}
    {activity.map(entry => <GroupRow key={entry.operation + '.' + entry.order}>
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Text className={className.text.subheading}>{entry.actor.name}</Text>
        <Text className={rowDetailText}>{entry.order ? groupDate(entry.savedAt) : 'Pending sync'}</Text>
      </View>
      {entry.changes.map((change, index) => <AccountText key={index}>
        {[change.action, change.person?.name, change.detail,
          change.occurredAt === undefined ? undefined : groupDate(change.occurredAt)].filter(Boolean).join(' · ')}
      </AccountText>)}
    </GroupRow>)}
  </GroupPage>;
}
