import { AccountButton } from '@/components/account/account-page';
import { GroupPanel, useGroupAction, useGroups } from '@/components/groups/group-page';
import { FieldError } from '@/components/groups/ledger-fields';
import type { GroupFeedback } from '@/services/groups/cache';
import { useRouter, type Href } from 'expo-router';

export function ledgerFeedbackRoute(item: GroupFeedback): Href {
  const draft = item.ledgerDraft;
  if (!draft) return '/groups';
  const params = { id: draft.groupId, feedbackId: item.id };
  switch (draft.kind) {
    case 'add-expense': return { pathname: '/group/[id]/expense-edit', params };
    case 'edit-expense': return { pathname: '/group/[id]/expense-edit', params: { ...params, expenseId: draft.expenseId } };
    case 'delete-expense': return { pathname: '/group/[id]/expense', params: { ...params, expenseId: draft.expenseId } };
    case 'record-payment': return { pathname: '/group/[id]/payment-edit', params };
    case 'edit-payment': return { pathname: '/group/[id]/payment-edit', params: { ...params, paymentId: draft.paymentId } };
    case 'void-payment': return { pathname: '/group/[id]/payment', params: { ...params, paymentId: draft.paymentId } };
    case 'set-currency': return { pathname: '/group/[id]/settings', params };
  }
}

export function GroupLedgerFeedback({ groupId, section }: { groupId: string; section: 'expenses' | 'payments' }) {
  const groups = useGroups();
  const router = useRouter();
  const action = useGroupAction();
  const items = groups.cache.feedback.filter(item => {
    const draft = item.ledgerDraft;
    if (draft?.groupId !== groupId) return false;
    return section === 'expenses' ? draft.kind.endsWith('expense') : draft.kind.endsWith('payment');
  });
  return items.map(item => <GroupPanel key={item.id} title="Saved change needs attention">
    <FieldError message={item.message} />
    <FieldError message={action.error} />
    <AccountButton title={item.code === 'stale-suggestion' ? 'Record as manual payment' : 'Review change'}
      onPress={() => router.push(ledgerFeedbackRoute(item))} />
    <AccountButton title="Dismiss" busy={action.busy} onPress={() => void action.submit(() => groups.dismissFeedback(item.id))} />
  </GroupPanel>);
}
