import { expect, jest, test } from '@jest/globals';
import { draftFromSplit, previewAllocation } from '../services/groups/allocation-draft';
import { applyLedger, emptyLedger, ledgerBalances, splitExpense, type FinancialInput, type SplitMethod } from '../services/groups/ledger';
import { currencyCode, moneyDisplay, moneyLabel, parseMoney } from '../services/groups/money';
import { schedulePaymentSuggestions, suggestPayments } from '../services/groups/suggestions';

const id = (index: number) => `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`;

test('payer and split drafts restore their inputs and preview amounts using the same rounding', () => {
  const members = [1, 2, 3].map(index => ({ id: id(index), name: String(index), status: 'active' as const }));
  const input = {
    method: 'percentage' as const,
    inputs: members.map((member, index) => ({ memberId: member.id, amount: [5000, 2500, 2500][index] })),
  };
  const draft = draftFromSplit(input, 'TRIP');
  expect(Object.values(draft.values)).toEqual(['50.00', '25.00', '25.00']);
  for (const role of ['payers', 'split'] as const) {
    const preview = previewAllocation(draft, role, members, 'TRIP', 1002);
    expect(preview.input).toEqual(input);
    expect(preview.amounts?.map(entry => entry.amount)).toEqual([501, 251, 250]);
  }
  expect(previewAllocation(draft, 'payers', members, 'TRIP', 1).error).toMatch(/positive amount/);
  expect(previewAllocation(draft, 'split', members.slice(0, 2), 'TRIP', 1002).error).toMatch(/no longer available/);
});

test.each<[SplitMethod, number, number[], number[]]>([
  ['equal', 1000, [0, 0, 0], [334, 333, 333]],
  ['equal', 1, [0, 0, 0], [1, 0, 0]],
  ['unequal', 12000, [6000, 4000, 2000], [6000, 4000, 2000]],
  ['percentage', 1200, [5000, 2500, 2500], [600, 300, 300]],
  ['percentage', 1000, [3333, 3334, 3333], [333, 334, 333]],
  ['shares', 1200, [2, 1, 1], [600, 300, 300]],
  ['adjustment', 1200, [300, 0, 0], [600, 300, 300]],
  ['adjustment', 4, [0, 1, 1], [1, 2, 1]],
  ['shares', Number.MAX_SAFE_INTEGER, [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 1],
    [4503599627370495, 4503599627370495, 1]],
])('splits %s exactly for a total of %i', (method, total, weights, owed) => {
  const inputs = weights.map((amount, index) => ({ memberId: id(index), amount })).reverse();
  expect(splitExpense(total, { method, inputs })).toEqual(owed.map((amount, index) => ({ memberId: id(index), amount })));
});

test('rejects invalid splits and enforces currency precision without float rounding', () => {
  expect(parseMoney('12,50', 'EUR')).toBe(1250);
  expect(parseMoney('12', 'JPY')).toBe(12);
  expect(parseMoney('1.234', 'KWD')).toBe(1234);
  expect(moneyLabel(1234, 'KWD')).toBe('KWD 1.234');
  expect(moneyLabel(1234, 'JPY')).toBe('JPY 1234');
  expect(moneyLabel(900719925474099100n, 'EUR')).toBe('EUR 9007199254740991.00');
  for (const [amount, currency] of [['1.1', 'JPY'], ['1.001', 'EUR'], ['1e2', 'USD'], ['9007199254740992', 'JPY']]) {
    expect(() => parseMoney(amount, currency)).toThrow();
  }
  expect(() => currencyCode('E$')).toThrow();
  expect(parseMoney('1.23', currencyCode('TRIP'))).toBe(123);
  expect(() => parseMoney('1.234', 'TRIP')).toThrow();
  expect(moneyDisplay(123, 'EUR')).toBe('€ 1.23');
  expect(moneyDisplay(123, 'TRIP')).toBe('TRIP 1.23');
  for (const [method, amount] of [['unequal', 99], ['percentage', 9900], ['adjustment', 101], ['shares', 0]] as const) {
    expect(() => splitExpense(100, { method, inputs: [{ memberId: id(1), amount }] })).toThrow();
  }
});

const nets = (amounts: number[]) => new Map(amounts.map((amount, index) => [id(index), BigInt(amount)]));

function expenseLedger(expenses: FinancialInput[]) {
  const members = [0, 1, 2].map(index => ({ id: id(index), name: String(index), status: 'active' as const }));
  let ledger = emptyLedger;
  for (const [index, financial] of expenses.entries()) {
    ({ ledger } = applyLedger({ members, ledger }, {
      kind: 'add-expense', id: id(10 + index), expense: { description: 'Trip expense', occurredAt: index, financial },
    }, id(0), index));
  }
  return ledger;
}

test('exact shares net out an intermediary in a chain of expenses', () => {
  const ledger = expenseLedger([
    {
      currency: 'EUR', total: 1001, payers: [{ memberId: id(0), amount: 1001 }],
      split: { method: 'unequal', inputs: [{ memberId: id(0), amount: 501 }, { memberId: id(1), amount: 500 }] },
    },
    {
      currency: 'EUR', total: 500, payers: [{ memberId: id(1), amount: 500 }],
      split: { method: 'equal', inputs: [{ memberId: id(2), amount: 0 }] },
    },
  ]);
  const balances = ledgerBalances(ledger).get('EUR')!;
  expect(balances).toEqual(nets([500, 0, -500]));
  expect(suggestPayments(balances)).toEqual([{ from: id(2), to: id(0), amount: 500n }]);
});

test('balances and suggested transfers stay exact above the safe integer range', () => {
  const ledger = expenseLedger([Number.MAX_SAFE_INTEGER, 2].map(total => ({
    currency: 'EUR', total, payers: [{ memberId: id(0), amount: total }],
    split: { method: 'equal', inputs: [{ memberId: id(1), amount: 0 }] },
  })));
  const balances = ledgerBalances(ledger).get('EUR')!;
  const expected = 9_007_199_254_740_993n;
  expect(balances).toEqual(new Map([[id(0), expected], [id(1), -expected]]));
  expect(suggestPayments(balances)).toEqual([{ from: id(1), to: id(0), amount: expected }]);
});

// Exhaustively try every debtor/creditor choice and every integer transfer
// amount for these small balances. This does not assume a zero-sum partition.
function exhaustiveCount(initial: number[]) {
  const cache = new Map<string, number>();
  function search(state: number[]): number {
    const key = state.join(',');
    const known = cache.get(key);
    if (known !== undefined) return known;
    if (state.every(amount => amount === 0)) return 0;
    let best = Infinity;
    for (const [i, debt] of state.entries()) {
      if (debt >= 0) continue;
      for (const [j, credit] of state.entries()) {
        for (let amount = 1; amount <= Math.min(-debt, credit); amount++) {
          const next = [...state];
          next[i] += amount;
          next[j] -= amount;
          best = Math.min(best, 1 + search(next));
        }
      }
    }
    cache.set(key, best);
    return best;
  }
  return search(initial);
}

function expectCleared(before: ReturnType<typeof nets>, transfers: ReturnType<typeof suggestPayments>) {
  const after = new Map(before);
  for (const { from, to, amount } of transfers) {
    expect(before.get(from)).toBeLessThan(0n);
    expect(before.get(to)).toBeGreaterThan(0n);
    expect(amount).toBeGreaterThan(0n);
    after.set(from, after.get(from)! + amount);
    after.set(to, after.get(to)! - amount);
  }
  expect([...after.values()].every(value => value === 0n)).toBe(true);
}

test('the exact algorithm beats largest-first matching and agrees with exhaustive search', () => {
  const example = nets([-9, -8, -2, 10, 9]);
  const suggestions = suggestPayments(example);
  expect(suggestions).toHaveLength(3);
  expect(suggestPayments(new Map([...example].reverse()))).toEqual(suggestions);
  expectCleared(example, suggestions);
  for (let a = 1; a <= 3; a++) {
    for (let b = 1; b <= 3; b++) {
      for (let c = 1; c < a + b; c++) {
        const input = [-a, -b, c, a + b - c];
        const transfers = suggestPayments(nets(input));
        expect(transfers).toHaveLength(exhaustiveCount(input));
        expectCleared(nets(input), transfers);
      }
    }
  }
  expect(suggestPayments(nets([-1, -2, -3, 1, 1, 4]))).toHaveLength(exhaustiveCount([-1, -2, -3, 1, 1, 4]));
});

test('the large-group fallback is deterministic, bounded, and clears all balances', () => {
  const balances = nets([-9, -8, -2, 10, 9, -1, -2, -3, -4, 5, 4, 1, -2, 2]);
  const transfers = suggestPayments(balances);
  expect(transfers.length).toBeLessThan(balances.size);
  expectCleared(balances, transfers);
  expect(suggestPayments(new Map([...balances].reverse()))).toEqual(transfers);
});

test('slow suggestions yield, signal at 250 ms, and can be superseded without publishing stale results', () => {
  jest.useFakeTimers();
  let now = 0;
  const clock = jest.spyOn(performance, 'now').mockImplementation(() => now += 6);
  try {
    const slow = jest.fn();
    const stale = jest.fn();
    const cancel = schedulePaymentSuggestions(new Map([['EUR', nets([-9, -8, -2, -1, -3, -4, 10, 9, 1, 2, 2, 3])]]), slow, stale);
    const input = jest.fn();
    setTimeout(input, 20);
    jest.advanceTimersByTime(249);
    expect(input).toHaveBeenCalledTimes(1);
    expect(slow).not.toHaveBeenCalled();
    expect(stale).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(slow).toHaveBeenCalledTimes(1);
    cancel();
    const fast = jest.fn();
    const result = jest.fn();
    schedulePaymentSuggestions(new Map([['USD', nets([-2, 2])]]), fast, result);
    jest.advanceTimersByTime(500);
    expect(stale).not.toHaveBeenCalled();
    expect(fast).not.toHaveBeenCalled();
    expect(result).toHaveBeenCalledWith([{ currency: 'USD', from: id(0), to: id(1), amount: 2n }]);
  } finally {
    clock.mockRestore();
    jest.useRealTimers();
  }
});
