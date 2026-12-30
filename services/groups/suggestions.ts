export type Transfer = { from: string; to: string; amount: bigint };
export type SuggestedPayment = Transfer & { currency: string };
type Balance = { id: string; amount: bigint };

const byId = (a: Balance, b: Balance) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const byAmount = (a: Balance, b: Balance) => a.amount === b.amount ? byId(b, a) : a.amount < b.amount ? -1 : 1;

function insert(queue: Balance[], balance: Balance) {
  let lo = 0;
  let hi = queue.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (byAmount(queue[mid], balance) < 0) lo = mid + 1;
    else hi = mid;
  }
  queue.splice(lo, 0, balance);
}

function* match(group: Balance[], transfers: Transfer[]) {
  const debtors = group.filter(entry => entry.amount < 0n).map(entry => ({ ...entry, amount: -entry.amount })).sort(byAmount);
  const creditors = group.filter(entry => entry.amount > 0n).sort(byAmount);
  while (debtors.length && creditors.length) {
    const debtor = debtors.pop()!;
    const creditor = creditors.pop()!;
    const amount = debtor.amount < creditor.amount ? debtor.amount : creditor.amount;
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    if (debtor.amount > amount) insert(debtors, { ...debtor, amount: debtor.amount - amount });
    if (creditor.amount > amount) insert(creditors, { ...creditor, amount: creditor.amount - amount });
    yield;
  }
}

// A payment graph with k connected components needs at least n - k edges;
// each component must sum to zero. A subset DP finds an ordering with the
// most zero-sum prefixes, whose boundaries give a maximum zero-sum partition.
export function* paymentSteps(balances: ReadonlyMap<string, bigint>): Generator<void, Transfer[]> {
  const members = [...balances].filter(([, amount]) => amount !== 0n).map(([id, amount]) => ({ id, amount })).sort(byId);
  const transfers: Transfer[] = [];
  if (members.length > 12) {
    yield* match(members, transfers);
    return transfers;
  }
  const limit = 1 << members.length;
  const sums = [0n];
  const count = new Uint8Array(limit);
  const chosen = new Uint8Array(limit);
  for (let mask = 1; mask < limit; mask++) {
    const low = mask & -mask;
    sums[mask] = sums[mask ^ low] + members[31 - Math.clz32(low)].amount;
    let best = -1;
    for (let bits = mask; bits; bits &= bits - 1) {
      const bit = bits & -bits;
      const score = count[mask ^ bit];
      if (score > best) {
        best = score;
        chosen[mask] = 31 - Math.clz32(bit);
      }
    }
    count[mask] = best + Number(sums[mask] === 0n);
    yield;
  }
  let group: Balance[] = [];
  for (let mask = limit - 1; mask;) {
    const index = chosen[mask];
    group.push(members[index]);
    mask ^= 1 << index;
    if (sums[mask] === 0n) {
      yield* match(group, transfers);
      group = [];
    }
  }
  return transfers;
}

export function suggestPayments(balances: ReadonlyMap<string, bigint>) {
  const work = paymentSteps(balances);
  for (let step = work.next(); ; step = work.next()) {
    if (step.done) return step.value;
  }
}

export function schedulePaymentSuggestions(balances: ReadonlyMap<string, ReadonlyMap<string, bigint>>,
  onSlow: () => void, onResults: (payments: SuggestedPayment[]) => void) {
  const currencies = balances.entries();
  const payments: SuggestedPayment[] = [];
  let current = currencies.next();
  let steps = current.done ? undefined : paymentSteps(current.value[1]);
  let timer: ReturnType<typeof setTimeout>;
  const spinner = setTimeout(onSlow, 250);
  function run() {
    const deadline = performance.now() + 5;
    do {
      if (current.done || !steps) {
        clearTimeout(spinner);
        onResults(payments);
        return;
      }
      const step = steps.next();
      if (step.done) {
        const [currency] = current.value;
        for (const payment of step.value) payments.push({ ...payment, currency });
        current = currencies.next();
        steps = current.done ? undefined : paymentSteps(current.value[1]);
      }
    } while (performance.now() < deadline);
    timer = setTimeout(run, 0);
  }
  timer = setTimeout(run, 0);
  return () => {
    clearTimeout(timer);
    clearTimeout(spinner);
  };
}
