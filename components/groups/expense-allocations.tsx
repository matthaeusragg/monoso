import { AccountButton, AccountText } from '@/components/account/account-page';
import { TagButtonRow } from '@/components/containers/tag-button-row';
import { GroupMissing, GroupPage, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow } from '@/components/groups/group-row';
import { FieldError, financialName, LedgerMemberCheck } from '@/components/groups/ledger-fields';
import { className } from '@/constants/classNames';
import { previewAllocation, type AllocationDraft, type AllocationRole } from '@/services/groups/allocation-draft';
import { financialMembers } from '@/services/groups/cache';
import { currencySymbol } from '@/services/groups/currencies';
import { expenseParticipants, splitMethods, type SplitMethod } from '@/services/groups/ledger';
import { moneyDisplay, moneyInput } from '@/services/groups/money';
import { useRouter } from 'expo-router';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';

type Selection = { role: AllocationRole; initial: AllocationDraft; currency: string; total?: number; expenseId?: string };
type DraftState = Partial<Record<AllocationRole, AllocationDraft>>;
type AllocationState = {
  selection?: Selection;
  drafts: DraftState;
  open: (selection: Selection) => void;
  save: (role: AllocationRole, draft: AllocationDraft) => void;
};

const AllocationContext = createContext<AllocationState | undefined>(undefined);

export function ExpenseAllocationProvider({ children }: { children: ReactNode }) {
  const [selection, open] = useState<Selection>();
  const [drafts, setDrafts] = useState<DraftState>({});
  return <AllocationContext.Provider value={{ selection, drafts, open,
    save: (role, draft) => setDrafts(current => ({ ...current, [role]: draft })),
  }}>{children}</AllocationContext.Provider>;
}

export function useExpenseAllocations() {
  const value = useContext(AllocationContext);
  if (!value) throw new Error('Open the expense editor to change allocations.');
  return value;
}

const fieldLabel = { unequal: 'Amount', percentage: 'Percentage', shares: 'Shares', adjustment: 'Adjustment' } as const;

function AllocationEditor({ selection }: { selection: Selection }) {
  const { group } = useGroupEntry();
  const router = useRouter();
  const { save } = useExpenseAllocations();
  const { role, currency, total } = selection;
  const [draft, setDraft] = useState(selection.initial);
  const [submitted, setSubmitted] = useState(false);
  if (!group) return <GroupMissing />;
  const isPayer = role === 'payers';
  const roster = financialMembers(group);
  const original = group.ledger?.expenses.find(expense => expense.id === selection.expenseId);
  const eligible = expenseParticipants(roster, original)[role];
  const listed = [...eligible, ...Object.keys(draft.values).filter(id => !eligible.some(member => member.id === id))
    .map(id => roster.find(member => member.id === id) ?? { id, name: 'Unavailable member', status: 'former' as const })];
  const preview = previewAllocation(draft, role, eligible, currency, total);
  const mode = draft.method;
  const remaining = mode === 'unequal' && total && preview.input
    ? BigInt(total) - preview.input.inputs.reduce((assigned, entry) => assigned + BigInt(entry.amount), 0n) : undefined;
  const showError = submitted || (preview.error && !preview.memberId && Object.keys(draft.values).some(id =>
    !eligible.some(member => member.id === id)));
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/group/[id]/expense-edit', params: { id: group.id } });
  };

  function setMethod(method: SplitMethod) {
    const next = Object.keys(draft.values).map(id => {
      const amount = preview.amounts?.find(item => item.memberId === id)?.amount;
      const value = method === 'shares' ? '1' : method === 'adjustment' ? '0'
        : method === 'unequal' && amount !== undefined && currency ? moneyInput(amount, currency) : '';
      return [id, value] as const;
    });
    setDraft({ method, values: Object.fromEntries(next) });
    setSubmitted(false);
  }

  return <GroupPage title={isPayer ? 'Paid by' : 'Split'} subtitle={group.name} onBack={back}>
    <TagButtonRow compact buttons={(Object.keys(splitMethods) as SplitMethod[]).map(method => ({
      label: splitMethods[method], selected: mode === method, disabled: group.leaving,
      onPress: () => { if (mode !== method) setMethod(method); },
    }))} />
    {mode !== 'equal' && <Text className={className.text.note}>{mode === 'adjustment'
      ? 'Enter extras for each participant. Use 0 to include someone without extras and leave others blank.'
      : 'Enter a value for each participant and leave others blank.'}</Text>}
    {total === undefined && <Text className={className.text.note}>Enter the expense total to preview amounts.</Text>}
    <View>
      {listed.map(member => {
        const name = `${financialName(member)}${member.id === group.me ? ' (you)' : ''}`;
        const computed = preview.amounts?.find(item => item.memberId === member.id)?.amount;
        const display = currency && computed !== undefined ? moneyDisplay(computed, currency) : undefined;
        if (mode === 'equal') return <GroupRow compact key={member.id}>
          <LedgerMemberCheck label={name} amount={display} selected={Object.hasOwn(draft.values, member.id)}
            disabled={group.leaving} onPress={() => setDraft(current => {
              const values = { ...current.values };
              if (Object.hasOwn(values, member.id)) delete values[member.id];
              else values[member.id] = '';
              return { ...current, values };
            })} />
        </GroupRow>;
        const unit = mode === 'percentage' ? '%' : mode === 'shares' ? 'shares' : currencySymbol(currency);
        return <GroupRow compact key={member.id}>
          <View className="flex-row items-center gap-2">
            <Text className={`${className.text.subheading} flex-1`}>{name}</Text>
            <View className="items-end">
              <View className="flex-row items-center gap-1">
                <TextInput className={`min-h-11 w-20 rounded-lg border px-2 text-right text-lg text-light-content-primary dark:text-dark-content-primary ${className.outline.control} ${className.surface.inset} focus:border-light-outline-focus dark:focus:border-dark-outline-focus`}
                  accessibilityLabel={`${fieldLabel[mode]} for ${name}`} value={draft.values[member.id] ?? ''}
                  onChangeText={value => setDraft(current => {
                    const values = { ...current.values };
                    if (value) values[member.id] = value;
                    else delete values[member.id];
                    return { ...current, values };
                  })}
                  keyboardType={mode === 'shares' ? 'number-pad' : 'decimal-pad'} editable={!group.leaving}
                  placeholder="—" />
                {!!unit && <Text className="text-base text-light-content-secondary dark:text-dark-content-secondary">{unit}</Text>}
              </View>
              {display && mode !== 'unequal' && <Text className={`${className.text.paragraph} mt-1`}>{display}</Text>}
            </View>
          </View>
          {showError && preview.memberId === member.id && <FieldError message={preview.error} />}
        </GroupRow>;
      })}
    </View>
    {remaining !== undefined && <Text className={className.text.note}>{remaining < 0n
      ? `Over by ${moneyDisplay(-remaining, currency)}` : `Remaining to assign ${moneyDisplay(remaining, currency)}`}</Text>}
    {showError && !preview.memberId && <FieldError message={preview.error} />}
    <AccountButton title="Done" variant="primary" disabled={group.leaving} onPress={() => {
      setSubmitted(true);
      if (preview.error) return;
      save(role, { ...draft, values: mode === 'equal' ? draft.values
        : Object.fromEntries(Object.entries(draft.values).filter(([, value]) => value.trim())) });
      back();
    }} />
  </GroupPage>;
}

export function ExpenseAllocationScreen({ role }: { role: AllocationRole }) {
  const { selection } = useExpenseAllocations();
  if (selection?.role === role) return <AllocationEditor selection={selection} />;
  return <GroupPage title={role === 'payers' ? 'Paid by' : 'Split'}>
    <AccountText>Open this screen from the expense editor.</AccountText>
  </GroupPage>;
}
