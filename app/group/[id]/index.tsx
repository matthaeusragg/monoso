import { AccountText } from '@/components/account/account-page';
import { TagButtonRow } from '@/components/containers/tag-button-row';
import { GroupMissing, GroupPage, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow, RowBalance, balanceTone, rowDetailText } from '@/components/groups/group-row';
import { FloatingActionButton } from '@/components/navigation/floating-action-button';
import { GroupLedgerFeedback } from '@/components/groups/ledger-feedback';
import { HeaderIconButton } from '@/components/navigation/header-icon-button';
import { className } from '@/constants/classNames';
import { financialMembers } from '@/services/groups/cache';
import { compareIds, ledgerBalances, memberNets, type Expense, type Payment } from '@/services/groups/ledger';
import { moneyDisplay } from '@/services/groups/money';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

type Entry = { type: 'expense'; record: Expense } | { type: 'payment'; record: Payment };

export default function GroupDetailsScreen() {
  const { group } = useGroupEntry();
  const router = useRouter();
  if (!group) return <GroupMissing />;
  const params = { id: group.id };
  const balances = memberNets(ledgerBalances(group.ledger), group.me);
  const names = new Map(financialMembers(group).map(member => [member.id, member.name]));
  const name = (id: string) => id === group.me ? 'You' : names.get(id) ?? 'Former member';
  const entries: Entry[] = [
    ...(group.ledger?.expenses ?? []).map(record => ({ type: 'expense' as const, record })),
    ...(group.ledger?.payments ?? []).map(record => ({ type: 'payment' as const, record })),
  ];
  entries.sort((a, b) => b.record.occurredAt - a.record.occurredAt
    || compareIds(a.record.id, b.record.id) || compareIds(a.type, b.type));
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const day = new Date(entry.record.occurredAt).toDateString();
    const dayEntries = days.get(day);
    if (dayEntries) dayEntries.push(entry);
    else days.set(day, [entry]);
  }
  const formatDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return <GroupPage title={group.name} headerActions={
    <HeaderIconButton label="Group settings" icon="gearshape"
      onPress={() => router.push({ pathname: '/group/[id]/settings', params })} />
  } floatingAction={
    <FloatingActionButton label="Add expense" disabled={group.leaving}
      onPress={() => router.push({ pathname: '/group/[id]/expense-edit', params })} />
  }>
    <TagButtonRow compact buttons={[
      { label: 'Balances', onPress: () => router.push({ pathname: '/group/[id]/balances', params }) },
      { label: 'Members', onPress: () => router.push({ pathname: '/group/[id]/members', params }) },
      { label: 'Activity', onPress: () => router.push({ pathname: '/group/[id]/activity', params }) },
      { label: 'Invitations', onPress: () => router.push({ pathname: '/group/[id]/invitations', params }) },
    ]} />
    {group.leaving && <AccountText>Leaving group · Pending sync</AccountText>}
    <View className="gap-1">
      {balances.length ? balances.map(({ amount, currency }) => <Text key={currency} className={`text-xl font-semibold ${balanceTone(amount)}`}>
        {amount < 0n ? 'You owe' : 'You are owed'} {moneyDisplay(amount < 0n ? -amount : amount, currency)}
      </Text>) : <Text className={className.text.paragraph}>You are settled up</Text>}
    </View>
    <GroupLedgerFeedback groupId={group.id} section="expenses" />
    <GroupLedgerFeedback groupId={group.id} section="payments" />
    {days.size === 0 && <AccountText>No expenses or payments yet.</AccountText>}
    {[...days].map(([day, items]) => <View key={day} className="mt-2">
      <Text accessibilityRole="header" className="py-1 text-base font-semibold text-light-content-primary dark:text-dark-content-primary">
        {formatDay.format(items[0].record.occurredAt)}
      </Text>
      {items.map(entry => {
        if (entry.type === 'payment') {
          const payment = entry.record;
          const recipient = payment.to === group.me ? 'you' : name(payment.to);
          const label = `${name(payment.from)} paid ${recipient} · ${moneyDisplay(payment.amount, payment.currency)}${payment.voidedAt !== undefined ? ' · Voided' : ''}`;
          return <GroupRow compact key={`payment:${payment.id}`} onPress={() => router.push({
            pathname: '/group/[id]/payment', params: { ...params, paymentId: payment.id },
          })}>
            <Text className={rowDetailText} numberOfLines={1}>{label}</Text>
          </GroupRow>;
        }
        const { id: expenseId, description, financial: { currency, payers }, owed } = entry.record;
        const net = (payers.find(payer => payer.memberId === group.me)?.amount ?? 0)
          - (owed.find(share => share.memberId === group.me)?.amount ?? 0);
        return <GroupRow key={`expense:${expenseId}`} onPress={() => router.push({
          pathname: '/group/[id]/expense', params: { ...params, expenseId },
        })}>
          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-1">
              <Text className={className.text.subheading}>{description}</Text>
              <Text className={rowDetailText}>Paid by {payers.map(payer => payer.memberId === group.me ? 'you' : name(payer.memberId)).join(', ')}</Text>
            </View>
            {net !== 0 && <RowBalance label={net < 0 ? 'You borrowed' : 'You lent'} amount={net} value={moneyDisplay(Math.abs(net), currency)} />}
          </View>
        </GroupRow>;
      })}
    </View>)}
  </GroupPage>;
}
