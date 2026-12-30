import { AccountButton, AccountText } from '@/components/account/account-page';
import { CurrencyAmountField } from '@/components/groups/currency-field';
import { useExpenseAllocations } from '@/components/groups/expense-allocations';
import { GroupMissing, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow, RowChevron } from '@/components/groups/group-row';
import { FieldError, LedgerDateField, LedgerField } from '@/components/groups/ledger-fields';
import { className } from '@/constants/classNames';
import { draftFromSplit, previewAllocation, type AllocationDraft, type AllocationRole } from '@/services/groups/allocation-draft';
import { financialMembers } from '@/services/groups/cache';
import { expenseDescription, expenseParticipants, expensePatch, splitMethods, type Expense, type ExpenseInput } from '@/services/groups/ledger';
import { currencyCode, moneyInput, parseMoney } from '@/services/groups/money';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

type GroupEntry = ReturnType<typeof useGroupEntry>;

function ExpenseForm({ group, groups, initial, original, target, feedbackId, notice }: {
  group: NonNullable<GroupEntry['group']>; groups: GroupEntry['groups']; initial?: ExpenseInput;
  original?: Expense; target?: string; feedbackId?: string; notice?: string;
}) {
  const router = useRouter();
  const { busy, error, submit } = useGroupAction();
  const { drafts, open } = useExpenseAllocations();
  const [hasDraft] = useState(!!initial);
  const [baseline] = useState(original);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [occurredAt, setOccurredAt] = useState(() => initial?.occurredAt ?? Date.now());
  const [currency, setCurrency] = useState(initial?.financial.currency ?? group.defaultCurrency ?? '');
  const [amount, setAmount] = useState(initial ? moneyInput(initial.financial.total, initial.financial.currency) : '');
  const [startingPayers] = useState<AllocationDraft>(() => {
    const financial = initial?.financial;
    if (!financial) return { method: 'equal', values: { [group.me]: '' } };
    return draftFromSplit(financial.payerSplit ?? {
      method: financial.payers.length === 1 ? 'equal' : 'unequal', inputs: financial.payers,
    }, financial.currency);
  });
  const [startingSplit] = useState<AllocationDraft>(() => initial
    ? draftFromSplit(initial.financial.split, initial.financial.currency)
    : { method: 'equal', values: Object.fromEntries(group.members.filter(member => !member.departed).map(member => [member.id, ''])) });
  const [submitted, setSubmitted] = useState(false);

  const roster = financialMembers(group);
  const current = group.ledger?.expenses.find(expense => expense.id === target);
  const eligible = expenseParticipants(roster, current);
  const disabled = busy || group.leaving;
  const payers = drafts.payers ?? startingPayers;
  const split = drafts.split ?? startingSplit;
  let descriptionError = '';
  let amountError = '';
  let title = '';
  let total: number | undefined;
  try { title = expenseDescription(description); }
  catch (issue) { descriptionError = (issue as Error).message; }
  try {
    if (!currency) throw new Error('Choose a currency.');
    const value = parseMoney(amount, currencyCode(currency));
    if (!value) throw new Error('Enter a total greater than zero.');
    total = value;
  } catch (issue) { amountError = (issue as Error).message; }

  // A text-only patch can still merge if the server has since changed the
  // financial roles. Any change to the allocation uses the current roster.
  const payerPreview = previewAllocation(payers, 'payers', roster, currency, total);
  const splitPreview = previewAllocation(split, 'split', roster, currency, total);
  const input = title && total && payerPreview.amounts && payerPreview.input && splitPreview.amounts && splitPreview.input
    ? { description: title, occurredAt, financial: {
      currency, total, payers: payerPreview.amounts, split: splitPreview.input,
      ...((!baseline || !!drafts.payers || baseline.financial.payerSplit) && { payerSplit: payerPreview.input }),
    } } : undefined;
  const patch = input && baseline ? expensePatch(baseline, input) : undefined;
  const financialChanged = !baseline || !current || !!patch?.financial;
  const payerError = financialChanged ? previewAllocation(payers, 'payers', eligible.payers, currency, total).error : payerPreview.error;
  const splitError = financialChanged ? previewAllocation(split, 'split', eligible.split, currency, total).error : splitPreview.error;

  function back() {
    if (router.canGoBack()) router.back();
    else if (target && current) router.replace({ pathname: '/group/[id]/expense', params: { id: group.id, expenseId: target } });
    else router.replace({ pathname: '/group/[id]', params: { id: group.id } });
  }

  function editAllocation(role: AllocationRole) {
    open({ role, initial: role === 'payers' ? payers : split, currency, total, expenseId: target });
    const params = { id: group.id };
    if (role === 'payers') router.push({ pathname: '/group/[id]/expense-edit/payers', params });
    else router.push({ pathname: '/group/[id]/expense-edit/split', params });
  }

  async function save() {
    setSubmitted(true);
    if (!input || payerError || splitError) return;
    if (await submit(async () => {
      const operation = { id: randomUUID(), groupId: group.id, expenseDraft: input };
      if (target && current) {
        if (patch && Object.keys(patch).length) {
          await groups.enqueue({ ...operation, kind: 'edit-expense', expenseId: target, patch }, feedbackId);
        } else if (feedbackId) await groups.dismissFeedback(feedbackId);
      } else {
        await groups.enqueue({ ...operation, kind: 'add-expense', expense: input }, feedbackId);
      }
    })) back();
  }

  const payerIds = Object.keys(payers.values).filter(id => payers.method === 'equal' || !!payers.values[id].trim());
  const payer = payerIds[0];
  const payerSummary = payerIds.length > 1 ? `${splitMethods[payers.method]} · ${payerIds.length} people`
    : payer ? payer === group.me ? 'You' : roster.find(member => member.id === payer)?.name ?? 'Former member' : 'Choose payers';

  if (target && !hasDraft) return <GroupPage title="Edit expense" onBack={back}>
    <AccountText>This expense has been deleted.</AccountText>
  </GroupPage>;

  return <GroupPage title={target ? 'Edit expense' : 'Add expense'} subtitle={group.name} error={error} message={notice} onBack={back}>
    <LedgerField label="Description" value={description} onChange={setDescription}
      error={submitted ? descriptionError : undefined} maxLength={200} disabled={disabled} />
    <CurrencyAmountField label="Total" currency={currency} onCurrency={setCurrency} amount={amount}
      onAmount={setAmount} error={submitted ? amountError : undefined} disabled={disabled} />
    <LedgerDateField label="Expense date and time" value={occurredAt} onChange={setOccurredAt} />
    <View>
      <GroupRow onPress={disabled ? undefined : () => editAllocation('payers')}>
        <View className="flex-row items-center gap-2">
          <Text className={`${className.text.subheading} flex-1`}>Paid by</Text>
          <Text className="text-lg text-light-content-secondary dark:text-dark-content-secondary">{payerSummary}</Text>
          <RowChevron />
        </View>
        {submitted && <FieldError message={payerError} />}
      </GroupRow>
      <GroupRow onPress={disabled ? undefined : () => editAllocation('split')}>
        <View className="flex-row items-center gap-2">
          <Text className={`${className.text.subheading} flex-1`}>Split</Text>
          <Text className="text-lg text-light-content-secondary dark:text-dark-content-secondary">{splitMethods[split.method]}</Text>
          <RowChevron />
        </View>
        {submitted && <FieldError message={splitError} />}
      </GroupRow>
    </View>
    {target && !current && <AccountText>This expense was deleted while you were editing. Your draft is still here.</AccountText>}
    <AccountButton title={target && !current ? 'Save as new expense' : 'Save expense'} variant="primary"
      disabled={disabled} onPress={() => void save()} />
  </GroupPage>;
}

export default function GroupExpenseEditScreen() {
  const { group, groups } = useGroupEntry();
  const { expenseId, feedbackId } = useLocalSearchParams<{ expenseId?: string; feedbackId?: string }>();
  if (!group) return <GroupMissing />;
  const original = group.ledger?.expenses.find(expense => expense.id === expenseId);
  const feedback = groups.cache.feedback.find(item => item.id === feedbackId && item.ledgerDraft?.groupId === group.id);
  const draft = feedback?.ledgerDraft;
  const initial = draft?.kind === 'edit-expense' && original ? { ...original, ...draft.patch }
    : draft?.expenseDraft ?? (draft?.kind === 'add-expense' ? draft.expense : original);
  return <ExpenseForm key={feedbackId ?? expenseId ?? 'new'} group={group} groups={groups} initial={initial}
    original={original} target={expenseId} feedbackId={feedback?.id} notice={feedback?.message} />;
}
