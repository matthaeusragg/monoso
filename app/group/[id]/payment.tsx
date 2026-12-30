import { AccountButton, AccountText } from '@/components/account/account-page';
import { confirmGroupChange, groupDate, GroupMissing, GroupPage, GroupPanel, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { financialName } from '@/components/groups/ledger-fields';
import { financialMembers } from '@/services/groups/cache';
import { moneyDisplay } from '@/services/groups/money';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';

export default function GroupPaymentScreen() {
  const { group, groups } = useGroupEntry();
  const { paymentId } = useLocalSearchParams<{ paymentId?: string }>();
  const router = useRouter();
  const action = useGroupAction();
  if (!group) return <GroupMissing />;
  const id = group.id;
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/group/[id]', params: { id } });
  const payment = group.ledger?.payments.find(entry => entry.id === paymentId);
  if (!payment) return <GroupPage title="View payment" onBack={back}>
    <AccountText>This payment is no longer available.</AccountText>
  </GroupPage>;
  const roster = financialMembers(group);
  const from = roster.find(member => member.id === payment.from);
  const to = roster.find(member => member.id === payment.to);
  const voided = payment.voidedAt !== undefined;
  return <GroupPage title={voided ? 'Voided settlement' : 'View payment'} subtitle={group.name} message={action.error} onBack={back}>
    <GroupPanel title={moneyDisplay(payment.amount, payment.currency)}>
      <AccountText>{from ? financialName(from) : 'Former member'} paid {to ? financialName(to) : 'Former member'}</AccountText>
      <AccountText>{groupDate(payment.occurredAt)}</AccountText>
      {voided && <AccountText>{payment.voidedAt ? `Voided ${groupDate(payment.voidedAt)}` : 'Voided · Pending sync'}</AccountText>}
    </GroupPanel>
    {!voided && <>
      <AccountButton title="Edit payment" variant="primary" disabled={group.leaving || action.busy} onPress={() => router.push({
      pathname: '/group/[id]/payment-edit', params: { id, paymentId: payment.id },
    })} />
      <AccountButton title="Void settlement" variant="destructive" disabled={group.leaving || action.busy}
        onPress={() => confirmGroupChange('Void this settlement?', 'This reverses its effect on both balances and keeps the payment in history.',
          'Void settlement', () => void action.submit(() => groups.enqueue({
            id: randomUUID(), groupId: id, kind: 'void-payment', paymentId: payment.id,
          })))} />
    </>}
  </GroupPage>;
}
