import { currencyCode, minorUnits, moneyLabel } from './money';
import { groupIdPattern, type Change, type Person } from './model';
import { suggestPayments } from './suggestions';

export const splitMethods = {
  equal: 'Equally', unequal: 'Unequally', percentage: 'By percentages', shares: 'By shares', adjustment: 'By adjustment',
} as const;
export type SplitMethod = keyof typeof splitMethods;
export type Allocation = { memberId: string; amount: number };
export type SplitInput = { method: SplitMethod; inputs: Allocation[] };
export type FinancialInput = {
  currency: string;
  total: number;
  payers: Allocation[];
  payerSplit?: SplitInput;
  split: SplitInput;
};
export type ExpenseInput = { description: string; occurredAt: number; financial: FinancialInput };
type Attribution = { createdBy: string; createdAt: number; updatedBy: string; updatedAt: number };
export type Expense = ExpenseInput & Attribution & { id: string; owed: Allocation[] };
export type PaymentInput = { from: string; to: string; currency: string; amount: number; occurredAt: number };
export type Payment = PaymentInput & Attribution & { id: string; voidedAt?: number; voidedBy?: string };
export type Ledger = {
  expenses: Expense[];
  payments: Payment[];
  // Keep participants referenced by removed expenses eligible for manual settlement.
  participants: string[];
  deletedExpenses?: string[];
};
export type LedgerEdit =
  | { kind: 'set-currency'; currency: string }
  | { kind: 'add-expense'; expense: ExpenseInput }
  | { kind: 'edit-expense'; expenseId: string; patch: Partial<ExpenseInput> }
  | { kind: 'delete-expense'; expenseId: string }
  | { kind: 'record-payment'; payment: PaymentInput; suggested?: boolean }
  | { kind: 'edit-payment'; paymentId: string; payment: PaymentInput }
  | { kind: 'void-payment'; paymentId: string };

const ledgerKinds = {
  'set-currency': true, 'add-expense': true, 'edit-expense': true, 'delete-expense': true,
  'record-payment': true, 'edit-payment': true, 'void-payment': true,
} satisfies Record<LedgerEdit['kind'], true>;

export function isLedgerEdit<Op extends { kind: string }>(op: Op): op is Op & LedgerEdit {
  return Object.hasOwn(ledgerKinds, op.kind);
}

export type LedgerMember = Person & { status: 'active' | 'name-only' | 'former'; departed?: boolean };
type LedgerGroup = { ledger?: Ledger; defaultCurrency?: string; members: readonly LedgerMember[] };
export const emptyLedger: Ledger = { expenses: [], payments: [], participants: [] };
export const compareIds = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
const sortAllocations = (items: Allocation[]) => items.sort((left, right) => compareIds(left.memberId, right.memberId));
const sum = (items: Allocation[]) => items.reduce((total, item) => total + BigInt(item.amount), 0n);

export class LedgerError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('This ledger change is invalid.');
  return value as Record<string, unknown>;
}

function ledgerId(value: unknown) {
  if (typeof value !== 'string' || !groupIdPattern.test(value)) throw new Error('Choose a valid group member or record.');
  return value;
}

function readAllocations(value: unknown, minimum: number, message: string) {
  if (!Array.isArray(value) || !value.length) throw new Error(message);
  const items = value.map(entry => {
    const { memberId, amount } = object(entry);
    return { memberId: ledgerId(memberId), amount: minorUnits(amount, minimum, message) };
  });
  if (new Set(items.map(item => item.memberId)).size !== items.length) {
    throw new Error('Select each member only once per role.');
  }
  return sortAllocations(items);
}

export function expenseDescription(input: unknown) {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value || value.length > 200 || /[\u0000\uD800-\uDFFF]/u.test(value)) {
    throw new Error('Enter an expense description between 1 and 200 characters.');
  }
  return value;
}

export function occurrence(input: unknown) {
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || Math.abs(input) > 8.64e15) {
    throw new Error('Enter a valid date and time.');
  }
  return input;
}

function weightedSplit(total: bigint, inputs: Allocation[]) {
  const weight = sum(inputs);
  const portions = inputs.map(({ memberId, amount }) => {
    const numerator = total * BigInt(amount);
    return { memberId, amount: numerator / weight, remainder: numerator % weight };
  });
  portions.sort((a, b) => a.remainder === b.remainder ? compareIds(a.memberId, b.memberId) : a.remainder > b.remainder ? -1 : 1);
  const leftover = Number(total - portions.reduce((assigned, entry) => assigned + entry.amount, 0n));
  return sortAllocations(portions.map(({ memberId, amount }, index) => ({
    memberId, amount: Number(amount) + Number(index < leftover),
  })));
}

export function splitExpense(total: number, { method, inputs }: SplitInput): Allocation[] {
  const target = BigInt(minorUnits(total, 1, 'Enter a total greater than zero.'));
  const amounts = readAllocations(inputs, method === 'shares' ? 1 : 0,
    method === 'shares' ? 'Enter positive whole-number shares for each selected member.' : 'Select members and enter valid split amounts.');
  switch (method) {
    case 'equal': return weightedSplit(target, amounts.map(entry => ({ ...entry, amount: 1 })));
    case 'unequal':
      if (sum(amounts) !== target) throw new Error('The owed amounts must add up to the expense total.');
      return amounts;
    case 'percentage':
      if (sum(amounts) !== 10_000n) throw new Error('Percentages must add up to 100%.');
      return weightedSplit(target, amounts);
    case 'shares': return weightedSplit(target, amounts);
    case 'adjustment': {
      const remaining = target - sum(amounts);
      if (remaining < 0n) throw new Error('Adjustments cannot exceed the expense total.');
      return weightedSplit(remaining, amounts.map(entry => ({ ...entry, amount: 1 })))
        .map((entry, index) => ({ ...entry, amount: entry.amount + amounts[index].amount }));
    }
    default: throw new Error('Choose a valid split method.');
  }
}

export function splitContributions(total: number, split: SplitInput) {
  const contributions = splitExpense(total, split);
  if (contributions.some(entry => entry.amount === 0)) throw new Error('Each payer must contribute a positive amount.');
  return contributions;
}

function readSplit(value: unknown): SplitInput {
  const split = object(value);
  const method = split.method as SplitMethod;
  if (typeof method !== 'string' || !Object.hasOwn(splitMethods, method)) throw new Error('Choose a valid split method.');
  const inputs = readAllocations(split.inputs, method === 'shares' ? 1 : 0,
    method === 'shares' ? 'Enter positive whole-number shares for each selected member.' : 'Select members and enter valid split amounts.');
  return { method, inputs: method === 'equal' ? inputs.map(entry => ({ ...entry, amount: 0 })) : inputs };
}

function readFinancial(value: unknown): FinancialInput {
  const input = object(value);
  const currency = currencyCode(input.currency);
  const total = minorUnits(input.total, 1, 'Enter a total greater than zero.');
  const payers = readAllocations(input.payers, 1, 'Select payers and enter positive contributions.');
  if (sum(payers) !== BigInt(total)) throw new Error('Payer contributions must add up to the expense total.');
  const split = readSplit(input.split);
  const payerSplit = input.payerSplit === undefined ? undefined : readSplit(input.payerSplit);
  if (payerSplit && !equalData(payers, splitContributions(total, payerSplit))) {
    throw new Error('Payer contributions must match the selected method and amounts.');
  }
  return { currency, total, payers, split, ...(payerSplit && { payerSplit }) };
}

function readExpensePatch(value: unknown): Partial<ExpenseInput> {
  const input = object(value);
  const patch: Partial<ExpenseInput> = {};
  if (input.description !== undefined) patch.description = expenseDescription(input.description);
  if (input.occurredAt !== undefined) patch.occurredAt = occurrence(input.occurredAt);
  if (input.financial !== undefined) patch.financial = readFinancial(input.financial);
  return patch;
}

function readPayment(value: unknown): PaymentInput {
  const payment = object(value);
  const from = ledgerId(payment.from);
  const to = ledgerId(payment.to);
  if (from === to) throw new Error('Choose two different members for the payment.');
  return { from, to, currency: currencyCode(payment.currency),
    amount: minorUnits(payment.amount, 1, 'Enter a payment amount greater than zero.'), occurredAt: occurrence(payment.occurredAt) };
}

export function readLedgerEdit(op: Record<string, unknown>): LedgerEdit | undefined {
  switch (op.kind) {
    case 'set-currency': return { kind: op.kind, currency: currencyCode(op.currency) };
    case 'add-expense': {
      const { description, occurredAt, financial } = readExpensePatch(op.expense);
      if (description === undefined || occurredAt === undefined || !financial) throw new Error('Complete the expense details.');
      return { kind: op.kind, expense: { description, occurredAt, financial } };
    }
    case 'edit-expense': return { kind: op.kind, expenseId: ledgerId(op.expenseId), patch: readExpensePatch(op.patch) };
    case 'delete-expense': return { kind: op.kind, expenseId: ledgerId(op.expenseId) };
    case 'record-payment':
      if (op.suggested !== undefined && typeof op.suggested !== 'boolean') throw new Error('Choose a valid payment type.');
      return { kind: op.kind, payment: readPayment(op.payment), suggested: op.suggested };
    case 'edit-payment': return { kind: op.kind, paymentId: ledgerId(op.paymentId), payment: readPayment(op.payment) };
    case 'void-payment': return { kind: op.kind, paymentId: ledgerId(op.paymentId) };
  }
}

export type Balances = Map<string, Map<string, bigint>>;

export function currencyBalanceKey(balances?: ReadonlyMap<string, bigint>) {
  return JSON.stringify([...balances ?? []].filter(([, amount]) => amount !== 0n)
    .sort(([a], [b]) => compareIds(a, b)).map(([id, amount]) => [id, amount.toString()]));
}

export function ledgerBalances(ledger: Ledger = emptyLedger): Balances {
  const currencies: Balances = new Map();
  function add(currency: string, id: string, amount: number) {
    let balances = currencies.get(currency);
    if (!balances) {
      balances = new Map();
      currencies.set(currency, balances);
    }
    balances.set(id, (balances.get(id) ?? 0n) + BigInt(amount));
  }
  for (const { financial: { currency, payers }, owed } of ledger.expenses) {
    for (const { memberId, amount } of payers) add(currency, memberId, amount);
    for (const { memberId, amount } of owed) add(currency, memberId, -amount);
  }
  for (const payment of ledger.payments) {
    if (payment.voidedAt !== undefined) continue;
    add(payment.currency, payment.from, payment.amount);
    add(payment.currency, payment.to, -payment.amount);
  }
  return new Map([...currencies].sort(([a], [b]) => compareIds(a, b)));
}

export function memberNets(balances: Balances, memberId: string) {
  return [...balances].flatMap(([currency, members]) => {
    const amount = members.get(memberId);
    return amount ? [{ currency, amount }] : [];
  });
}

export function hasOpenBalances(ledger: Ledger | undefined) {
  return [...ledgerBalances(ledger).values()].some(nets => [...nets.values()].some(amount => amount !== 0n));
}

export function balanceLabels(ledger: Ledger | undefined, memberId: string, format = moneyLabel) {
  return memberNets(ledgerBalances(ledger), memberId).map(({ currency, amount }) =>
    amount < 0n ? `You owe ${format(-amount, currency)}` : `You’re owed ${format(amount, currency)}`);
}

export function expenseParticipants(members: readonly LedgerMember[], previous?: Expense) {
  const active = members.filter(member => member.status !== 'former');
  const former = members.filter(member => member.status === 'former');
  return {
    payers: [...active, ...former.filter(member => previous?.financial.payers.some(entry => entry.memberId === member.id))],
    split: [...active, ...former.filter(member => previous?.owed.some(entry => entry.memberId === member.id))],
  };
}

export function paymentParticipants(group: LedgerGroup) {
  const history = new Set(group.ledger?.participants);
  return group.members.filter(member => member.status !== 'former' || history.has(member.id));
}

function validateSelection(entries: Allocation[], members: LedgerMember[], role: string) {
  const eligible = new Set(members.map(member => member.id));
  if (entries.some(entry => !eligible.has(entry.memberId))) {
    throw new LedgerError(409, `A selected ${role} is no longer available. Review the member selection.`);
  }
}

function equalData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const entries = Object.entries(a);
  return entries.length === Object.keys(b).length && entries.every(([key, value]) => Object.hasOwn(b, key)
    && equalData(value, (b as Record<string, unknown>)[key]));
}

export function expensePatch(before: ExpenseInput, next: ExpenseInput): Partial<ExpenseInput> {
  const patch: Partial<ExpenseInput> = {};
  if (before.description !== next.description) patch.description = next.description;
  if (before.occurredAt !== next.occurredAt) patch.occurredAt = next.occurredAt;
  // JSONB can reorder object keys, so compare canonical allocations by content.
  if (!equalData(readFinancial(before.financial), readFinancial(next.financial))) patch.financial = next.financial;
  return patch;
}

export function paymentChanges(before: PaymentInput, next: PaymentInput) {
  return (['from', 'to', 'currency', 'amount', 'occurredAt'] as const).filter(key => before[key] !== next[key]);
}

export type LedgerOperation = LedgerEdit & { id: string };

export function applyLedger(group: LedgerGroup, op: LedgerOperation, actor: string, now: number,
  checkSuggestion: (payment: PaymentInput, ledger: Ledger) => void = validateSuggestion) {
  const ledger = group.ledger ?? emptyLedger;
  const person = (id: string) => {
    const member = group.members.find(entry => entry.id === id);
    return { id, name: member?.name ?? 'Former member' };
  };
  const changed: Change[] = [];
  let defaultCurrency = group.defaultCurrency;
  let expenses = ledger.expenses;
  let payments = ledger.payments;
  let participants = ledger.participants;
  let deletedExpenses = ledger.deletedExpenses;
  const remember = (ids: string[]) => { participants = [...new Set([...participants, ...ids])]; };
  const stamp = { updatedBy: actor, updatedAt: now };
  const newRecord = { id: op.id, createdBy: actor, createdAt: now, ...stamp };
  const paymentDetail = (payment: PaymentInput, when: string) => {
    changed.push({ action: `${when} · ${moneyLabel(payment.amount, payment.currency)}`, occurredAt: payment.occurredAt },
      { action: 'Paid by', person: person(payment.from) }, { action: 'Paid to', person: person(payment.to) });
  };
  switch (op.kind) {
    case 'set-currency': {
      const currency = currencyCode(op.currency);
      if (defaultCurrency !== currency) {
        changed.push({ action: 'Changed the default expense currency', detail: defaultCurrency ? `${defaultCurrency} → ${currency}` : currency });
        defaultCurrency = currency;
      }
      break;
    }
    case 'add-expense':
    case 'edit-expense': {
      const previous = op.kind === 'edit-expense' ? expenses.find(item => item.id === op.expenseId) : undefined;
      if (op.kind === 'edit-expense' && !previous) throw new LedgerError(409, 'This expense has been deleted.');
      if (op.kind === 'add-expense' && (expenses.some(item => item.id === op.id) || deletedExpenses?.includes(op.id))) {
        throw new LedgerError(409, 'This expense ID was already used.');
      }
      const next = op.kind === 'add-expense' ? op.expense : { ...previous!, ...op.patch };
      const patch = previous ? expensePatch(previous, next) : next;
      if (!Object.keys(patch).length) break;
      const { financial } = next;
      const owed = patch.financial ? splitExpense(financial.total, financial.split) : previous!.owed;
      if (patch.financial) {
        const eligible = expenseParticipants(group.members, previous);
        validateSelection(financial.payers, eligible.payers, 'payer');
        validateSelection(owed, eligible.split, 'split participant');
      }
      const updated: Expense = { ...(previous ?? newRecord), ...next, ...stamp, owed };
      expenses = previous ? expenses.map(item => item.id === updated.id ? updated : item) : [...expenses, updated];
      remember([actor, ...[...financial.payers, ...owed].map(entry => entry.memberId)]);
      changed.push({ action: previous ? 'Edited expense' : 'Added expense', detail: next.description,
        recordId: updated.id, occurredAt: next.occurredAt });
      if (previous && patch.description !== undefined) changed.push({ action: 'Changed description', detail: previous.description });
      if (previous && patch.occurredAt !== undefined) changed.push({ action: 'Changed expense time', occurredAt: previous.occurredAt });
      if (patch.financial) {
        const old = previous?.financial;
        if (!old || old.total !== financial.total || old.currency !== financial.currency) {
          const amount = moneyLabel(financial.total, financial.currency);
          const action = !old ? 'Total' : old.currency === financial.currency ? 'Changed total'
            : old.total === financial.total ? 'Changed currency' : 'Changed currency and total';
          changed.push({ action,
            detail: old ? `${moneyLabel(old.total, old.currency)} → ${amount}` : amount });
        }
        if (!old || old.currency !== financial.currency || !equalData(old.payers, financial.payers)
          || !equalData(old.payerSplit, financial.payerSplit)) {
          if (old) changed.push({ action: 'Changed payer contributions' });
          for (const entry of financial.payers) changed.push({ action: 'Paid by', person: person(entry.memberId),
            detail: moneyLabel(entry.amount, financial.currency) });
        }
        if (!old || old.currency !== financial.currency || !equalData(old.split, financial.split) || !equalData(previous?.owed, owed)) {
          changed.push({ action: previous ? 'Changed split' : 'Split', detail: splitMethods[financial.split.method] });
          for (const entry of owed) changed.push({ action: 'Owed share', person: person(entry.memberId),
            detail: moneyLabel(entry.amount, financial.currency) });
        }
      }
      if (!previous && defaultCurrency === undefined) {
        defaultCurrency = financial.currency;
        changed.push({ action: 'Set the first default expense currency', detail: defaultCurrency });
      }
      break;
    }
    case 'delete-expense': {
      const previous = expenses.find(item => item.id === op.expenseId);
      if (!previous) break;
      expenses = expenses.filter(item => item.id !== op.expenseId);
      deletedExpenses = [...deletedExpenses ?? [], previous.id];
      remember([actor]);
      changed.push({ action: 'Deleted expense', recordId: previous.id, occurredAt: previous.occurredAt,
        detail: `${previous.description} · ${moneyLabel(previous.financial.total, previous.financial.currency)}` });
      break;
    }
    case 'record-payment':
    case 'edit-payment': {
      const previous = op.kind === 'edit-payment' ? payments.find(item => item.id === op.paymentId) : undefined;
      if (op.kind === 'edit-payment' && (!previous || previous.voidedAt !== undefined)) {
        throw new LedgerError(409, 'This payment is no longer editable.');
      }
      if (op.kind === 'record-payment' && payments.some(item => item.id === op.id)) {
        throw new LedgerError(409, 'This payment already exists.');
      }
      const payment = op.payment;
      if (previous && !paymentChanges(previous, payment).length) break;
      if (op.kind === 'record-payment' && op.suggested) checkSuggestion(payment, ledger);
      validateSelection([{ memberId: payment.from, amount: payment.amount }, { memberId: payment.to, amount: payment.amount }],
        paymentParticipants(group), 'payment member');
      const updated: Payment = { ...(previous ?? newRecord), ...payment, ...stamp };
      payments = previous ? payments.map(item => item.id === updated.id ? updated : item) : [...payments, updated];
      remember([actor, payment.from, payment.to]);
      changed.push({ action: previous ? 'Edited payment' : 'Recorded payment', recordId: updated.id });
      if (previous) {
        const fields = { from: 'payer', to: 'recipient', amount: 'amount', currency: 'currency', occurredAt: 'payment time' };
        changed.push({ action: 'Changed payment fields', detail: paymentChanges(previous, payment).map(key => fields[key]).join(', ') });
        paymentDetail(previous, 'Previous payment');
      }
      paymentDetail(payment, 'Saved payment');
      break;
    }
    case 'void-payment': {
      const previous = payments.find(item => item.id === op.paymentId);
      if (!previous || previous.voidedAt !== undefined) break;
      payments = payments.map(item => item.id === op.paymentId ? { ...item, ...stamp, voidedAt: now, voidedBy: actor } : item);
      remember([actor]);
      changed.push({ action: 'Voided settlement', recordId: previous.id });
      paymentDetail(previous, 'Voided payment');
      break;
    }
  }
  return { changed, defaultCurrency, ledger: { expenses, payments, participants, deletedExpenses } };
}

function validateSuggestion(payment: PaymentInput, ledger: Ledger) {
  const matches = suggestPayments(ledgerBalances(ledger).get(payment.currency) ?? new Map())
    .some(entry => entry.from === payment.from && entry.to === payment.to && entry.amount >= BigInt(payment.amount));
  if (!matches) throw new LedgerError(409, 'That suggested payment changed. Review the updated suggestions before recording it.', 'stale-suggestion');
}
