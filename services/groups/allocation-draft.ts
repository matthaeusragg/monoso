import { compareIds, splitContributions, splitExpense, type LedgerMember, type SplitInput, type SplitMethod } from './ledger';
import { decimalAmount, moneyInput, parseDecimal, parseMoney } from './money';

export type AllocationRole = 'payers' | 'split';
export type AllocationDraft = { method: SplitMethod; values: Record<string, string> };

export function draftFromSplit(split: SplitInput, currency: string): AllocationDraft {
  return { method: split.method, values: Object.fromEntries(split.inputs.map(({ memberId, amount }) => [
    memberId, split.method === 'equal' ? '' : split.method === 'shares' ? String(amount)
      : split.method === 'percentage' ? decimalAmount(amount, 2) : moneyInput(amount, currency),
  ])) };
}

export function previewAllocation(draft: AllocationDraft, role: AllocationRole, members: readonly LedgerMember[],
  currency: string, total: number | undefined) {
  const entries = Object.entries(draft.values).filter(([, value]) => draft.method === 'equal' || !!value.trim())
    .sort(([a], [b]) => compareIds(a, b));
  if (!entries.length) return { error: role === 'payers' ? 'Choose at least one payer.' : 'Choose at least one person to split with.' };
  const eligible = new Set(members.map(member => member.id));
  if (entries.some(([id]) => !eligible.has(id))) {
    return { error: 'A selected member is no longer available for this role. Update the selection.' };
  }
  if (!currency && (draft.method === 'unequal' || draft.method === 'adjustment')) return {};
  const inputs = [];
  for (const [memberId, raw] of entries) {
    try {
      const amount = draft.method === 'equal' ? 0
        : draft.method === 'shares' ? parseDecimal(raw, 0)
          : draft.method === 'percentage' ? parseDecimal(raw, 2) : parseMoney(raw, currency);
      if (draft.method === 'shares' && amount === 0) throw new Error('Enter at least one share or clear the field.');
      inputs.push({ memberId, amount });
    } catch (issue) {
      return { memberId, error: (issue as Error).message };
    }
  }
  const input = { method: draft.method, inputs };
  if (!total) return { input };
  try {
    const amounts = (role === 'payers' ? splitContributions : splitExpense)(total, input);
    return { input, amounts };
  } catch (issue) {
    return { input, error: role === 'payers' && draft.method === 'unequal'
      ? 'Payer contributions must be positive and add up to the expense total.' : (issue as Error).message };
  }
}
