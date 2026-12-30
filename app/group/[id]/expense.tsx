import { AccountButton, AccountText } from '@/components/account/account-page';
import { confirmGroupChange, groupDate, GroupMissing, GroupPage, GroupPanel, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow } from '@/components/groups/group-row';
import { className } from '@/constants/classNames';
import { financialMembers } from '@/services/groups/cache';
import { splitMethods } from '@/services/groups/ledger';
import { moneyDisplay } from '@/services/groups/money';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text, View } from 'react-native';

export default function GroupExpenseScreen() {
  const { group, groups } = useGroupEntry();
  const { expenseId } = useLocalSearchParams<{ expenseId?: string }>();
  const router = useRouter();
  const action = useGroupAction();
  if (!group) return <GroupMissing />;
  const id = group.id;
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/group/[id]', params: { id } });
  const expense = group.ledger?.expenses.find(entry => entry.id === expenseId);
  if (!expense) return <GroupPage title="View expense" onBack={back}>
    <AccountText>This expense has been deleted.</AccountText>
  </GroupPage>;
  const members = new Map(financialMembers(group).map(member => [member.id, member.name]));
  const { financial, owed } = expense;
  const sections = [
    { label: 'Paid by', entries: financial.payers },
    { label: `Split · ${splitMethods[financial.split.method]}`, entries: owed },
  ];
  return <GroupPage title="View expense" subtitle={group.name} message={action.error} onBack={back}>
    <GroupPanel title={expense.description}>
      <Text className={className.text.heading3}>{moneyDisplay(financial.total, financial.currency)}</Text>
      <Text className={className.text.note}>{groupDate(expense.occurredAt)}</Text>
    </GroupPanel>
    {sections.map(({ label, entries }) => <View key={label}>
      <Text accessibilityRole="header" className={className.text.subheading}>{label}</Text>
      {entries.map(entry => <GroupRow key={entry.memberId} compact>
        <View className="flex-row items-center justify-between gap-2">
          <AccountText>{members.get(entry.memberId) ?? 'Former member'}</AccountText>
          <Text className={className.text.subheading2}>{moneyDisplay(entry.amount, financial.currency)}</Text>
        </View>
      </GroupRow>)}
    </View>)}
    <AccountButton title="Edit expense" variant="primary" disabled={group.leaving || action.busy} onPress={() => router.push({
      pathname: '/group/[id]/expense-edit', params: { id, expenseId: expense.id },
    })} />
    <AccountButton title="Delete expense" variant="destructive" disabled={group.leaving || action.busy}
      onPress={() => confirmGroupChange('Delete this expense?', 'Its amounts will be removed from the group balances.',
        'Delete expense', () => void action.submit(() => groups.enqueue({
          id: randomUUID(), groupId: id, kind: 'delete-expense', expenseId: expense.id,
        })).then(saved => { if (saved) back(); }))} />
  </GroupPage>;
}
