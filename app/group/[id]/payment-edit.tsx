import { AccountButton, AccountText } from '@/components/account/account-page';
import { GroupMissing, GroupPage, GroupPanel, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { FieldError, financialName, LedgerDateField, LedgerMemberPicker } from '@/components/groups/ledger-fields';
import { CurrencyAmountField } from '@/components/groups/currency-field';
import { financialMembers } from '@/services/groups/cache';
import { currencyBalanceKey, ledgerBalances, paymentParticipants, type PaymentInput } from '@/services/groups/ledger';
import { currencyCode, moneyInput, moneyDisplay, parseMoney } from '@/services/groups/money';
import { schedulePaymentSuggestions } from '@/services/groups/suggestions';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

type Params = { paymentId?: string; feedbackId?: string; selectionId?: string };
type GroupEntry = ReturnType<typeof useGroupEntry>;
type Suggestion = { max: bigint; snapshot: string };

function PaymentForm({ group, groups, initial, target, suggestion, feedbackId, notice, onDone, onBack }: {
  group: NonNullable<GroupEntry['group']>; groups: GroupEntry['groups']; target?: string;
  initial?: Omit<PaymentInput, 'occurredAt'> & { occurredAt?: number };
  suggestion?: Suggestion; feedbackId?: string; notice?: string; onDone: () => void; onBack: () => void;
}) {
  const action = useGroupAction();
  const [manual, setManual] = useState(!suggestion);
  const [from, setFrom] = useState(initial?.from ?? group.me);
  const [to, setTo] = useState(initial?.to ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? group.defaultCurrency ?? '');
  const [amount, setAmount] = useState(initial ? moneyInput(initial.amount, initial.currency) : '');
  const [occurredAt, setOccurredAt] = useState(() => initial?.occurredAt ?? Date.now());
  const [submitted, setSubmitted] = useState(false);
  const [checked, setChecked] = useState<{ key: string; max?: bigint }>();
  const all = financialMembers(group);
  const roster = paymentParticipants({ ...group, members: all });
  const label = (id: string) => {
    const member = all.find(entry => entry.id === id);
    return member ? financialName(member) : 'Former member';
  };
  const nets = useMemo(() => ledgerBalances(group.ledger), [group.ledger]);
  const currencyNets = nets.get(currency);
  const balanceKey = currencyBalanceKey(currencyNets);
  const needsCheck = !!suggestion && !manual && suggestion.snapshot !== balanceKey;
  useEffect(() => {
    if (!needsCheck) return;
    return schedulePaymentSuggestions(new Map([[currency, currencyNets ?? new Map()]]), () => {}, payments => {
      setChecked({ key: balanceKey, max: payments.find(payment => payment.from === from && payment.to === to)?.amount });
    });
  }, [needsCheck, balanceKey, currency, currencyNets, from, to]);

  const original = group.ledger?.payments.find(payment => payment.id === target);
  const gone = !!target && (!original || original.voidedAt !== undefined);
  const checking = needsCheck && checked?.key !== balanceKey;
  const available = needsCheck ? checked?.max : suggestion?.max;
  const stale = needsCheck && !checking && available === undefined;
  const disabled = action.busy || group.leaving;
  let code = '';
  let value = 0;
  let currencyError = '';
  let valueError = '';
  try { code = currencyCode(currency.trim().toUpperCase()); }
  catch (error) { currencyError = (error as Error).message; }
  if (code) {
    try {
      value = parseMoney(amount, code);
      if (!value) throw new Error('Enter a payment amount greater than zero.');
      if (!manual && available !== undefined && BigInt(value) > available) {
        throw new Error(`Enter an amount up to ${moneyDisplay(available, code)}.`);
      }
    } catch (error) { valueError = (error as Error).message; }
  }
  const memberError = !roster.some(member => member.id === from) || !roster.some(member => member.id === to)
    ? 'Choose an available payer and recipient.' : from === to ? 'Choose two different members.' : '';
  const invalid = !!(memberError || currencyError || valueError);
  const suggestionReduced = needsCheck && !checking && available !== undefined && BigInt(value) > available;

  async function save() {
    setSubmitted(true);
    if (disabled || gone || stale || checking || invalid) return;
    const payment = { from, to, currency: code, amount: value, occurredAt };
    if (await action.submit(() => groups.enqueue(target ? {
      id: randomUUID(), groupId: group.id, kind: 'edit-payment', paymentId: target, payment,
    } : {
      id: randomUUID(), groupId: group.id, kind: 'record-payment', payment, suggested: !manual,
    }, feedbackId))) onDone();
  }

  return <GroupPage title={target ? 'Edit payment' : manual ? 'Record payment' : 'Settle up'} subtitle={group.name}
    error={action.error} message={notice} onBack={onBack}>
    <AccountText>Record a payment made outside monoso.</AccountText>
    {checking && <AccountText>Checking the latest suggested amount…</AccountText>}
    {(stale || suggestionReduced) && <GroupPanel title="The suggestion changed">
      <AccountText>{suggestionReduced && available !== undefined
        ? `The updated suggestion is ${moneyDisplay(available, currency)}. Change the amount or record it manually if it was already sent.`
        : 'Return to Balances to review the latest suggestions, or record it manually if it was already sent.'}</AccountText>
      <AccountButton title="Record as manual payment" onPress={() => setManual(true)} />
    </GroupPanel>}
    {gone && <FieldError message="This payment was voided. You can no longer change it." />}
    <GroupPanel title="Payment details">
      {manual ? <>
        <LedgerMemberPicker label="Paid by" value={from} members={roster} onChange={setFrom} disabled={disabled} />
        <LedgerMemberPicker label="Paid to" value={to} members={roster} onChange={setTo} disabled={disabled} />
      </> : <AccountText>{label(from)} pays {label(to)} in {currency}</AccountText>}
      {submitted && <FieldError message={memberError} />}
      <CurrencyAmountField label="Payment amount" amount={amount} onAmount={setAmount} currency={currency}
        onCurrency={manual ? setCurrency : undefined} error={submitted ? currencyError || valueError : undefined}
        disabled={disabled} />
      <LedgerDateField label="Payment date and time" value={occurredAt} onChange={setOccurredAt} />
    </GroupPanel>
    <AccountButton title="Save payment" variant="primary" disabled={disabled || gone || stale || checking}
      onPress={() => void save()} />
  </GroupPage>;
}

export default function GroupPaymentEditScreen() {
  const { group, groups } = useGroupEntry();
  const params = useLocalSearchParams<Params>();
  const router = useRouter();
  const suggested = groups.getSelectedPayment(group?.id, params.selectionId);
  if (!group) return <GroupMissing />;
  const id = group.id;
  const back = () => {
    if (router.canGoBack()) router.back();
    else if (params.paymentId) router.replace({ pathname: '/group/[id]/payment', params: { id, paymentId: params.paymentId } });
    else router.replace({ pathname: '/group/[id]/balances', params: { id } });
  };
  const payment = group.ledger?.payments.find(entry => entry.id === params.paymentId);
  const feedback = groups.cache.feedback.find(item => item.id === params.feedbackId && item.ledgerDraft?.groupId === id);
  const draft = feedback?.ledgerDraft;
  const savedInput = draft?.kind === 'record-payment' || draft?.kind === 'edit-payment' ? draft.payment : undefined;
  if (params.selectionId && !suggested) {
    return <GroupPage title="Settle up" subtitle={group.name} onBack={back}>
      <AccountText>This suggestion is no longer available. Open Balances to review the latest suggestions.</AccountText>
      <AccountButton title="Back to Balances" onPress={back} />
    </GroupPage>;
  }
  const largestPayment = BigInt(Number.MAX_SAFE_INTEGER);
  const suggestedPayment = suggested && {
    from: suggested.from, to: suggested.to, currency: suggested.currency,
    amount: Number(suggested.amount > largestPayment ? largestPayment : suggested.amount),
  };

  return <PaymentForm key={feedback?.id ?? params.paymentId ?? params.selectionId ?? 'new'} group={group} groups={groups}
    target={draft?.kind === 'edit-payment' ? draft.paymentId : params.paymentId}
    initial={savedInput ?? payment ?? suggestedPayment}
    suggestion={suggested && { max: suggested.amount, snapshot: suggested.balanceKey }}
    feedbackId={feedback?.id} notice={feedback?.message} onDone={back} onBack={back} />;
}
