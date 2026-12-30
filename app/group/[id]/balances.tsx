import { AccountText } from '@/components/account/account-page';
import { TagActionButton, TagButtonRow } from '@/components/containers/tag-button-row';
import { GroupMissing, GroupPage, useGroupEntry, useGroups } from '@/components/groups/group-page';
import { GroupRow, RowBalance, RowChevron, rowDetailText } from '@/components/groups/group-row';
import { GroupLedgerFeedback } from '@/components/groups/ledger-feedback';
import { financialName } from '@/components/groups/ledger-fields';
import { useAppTheme } from '@/hooks/use-app-theme';
import { className } from '@/constants/classNames';
import { financialMembers } from '@/services/groups/cache';
import { currencyBalanceKey, ledgerBalances, type Balances, type LedgerMember } from '@/services/groups/ledger';
import { moneyDisplay } from '@/services/groups/money';
import { schedulePaymentSuggestions, type SuggestedPayment } from '@/services/groups/suggestions';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import TouchableOpacity from '@/components/elements/themed-touchable-opacity';

function BalanceSections({ id, balances, roster, leaving, focused, expanded, toggle }: {
  id: string; balances: Balances; roster: LedgerMember[]; leaving?: boolean; focused: boolean;
  expanded: ReadonlySet<string>; toggle: (key: string) => void;
}) {
  const router = useRouter();
  const theme = useAppTheme();
  const { selectPayment } = useGroups();
  const [snapshot] = useState(balances);
  const [payments, setPayments] = useState<SuggestedPayment[]>();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (focused && snapshot.size) return schedulePaymentSuggestions(snapshot, () => setSlow(true), setPayments);
  }, [focused, snapshot]);
  const names = new Map(roster.map(member => [member.id, financialName(member)]));
  const membersFor = (nets?: ReadonlyMap<string, bigint>) => roster.filter(member => member.status !== 'former' || !!nets?.get(member.id));
  const settled = ![...balances.values()].some(nets => [...nets.values()].some(amount => amount !== 0n));

  return <>
    {settled && <AccountText>Everyone is settled up</AccountText>}
    {slow && !payments && <ActivityIndicator color={theme.content.accent} accessible accessibilityLabel="Calculating suggested payments" />}
    {!balances.size && membersFor().map(member => <GroupRow key={member.id}>
      <View className="flex-row items-center justify-between gap-2">
        <Text className={className.text.subheading}>{financialName(member)}</Text>
        <RowBalance label="Settled up" />
      </View>
    </GroupRow>)}
    {[...balances].map(([currency, nets]) => <View key={currency}>
      <Text accessibilityRole="header" className={`${className.text.subheading} pb-1 pt-2`}>{currency}</Text>
      {membersFor(nets).map(member => {
        const amount = nets.get(member.id) ?? 0n;
        const verb = amount < 0n ? 'Owes' : 'Is owed';
        const formatted = moneyDisplay(amount < 0n ? -amount : amount, currency);
        const rowKey = `${currency}:${member.id}`;
        const open = expanded.has(rowKey);
        const heading = <View className="flex-row items-center gap-3">
          <Text className={`${className.text.subheading} flex-1`}>{financialName(member)}</Text>
          {amount !== 0n ? <RowBalance label={verb} amount={amount} value={formatted} /> : <RowBalance label="Settled up" />}
          {amount !== 0n && <RowChevron expanded={open} />}
        </View>;
        const related = open && payments?.filter(payment => payment.currency === currency && (payment.from === member.id || payment.to === member.id));
        return <GroupRow key={rowKey}>
          {amount !== 0n ? <TouchableOpacity accessibilityRole="button" aria-expanded={open}
            accessibilityLabel={`${financialName(member)} ${verb.toLowerCase()} ${formatted}`}
            onPress={() => toggle(rowKey)}>{heading}</TouchableOpacity> : heading}
          {related && related.map(payment => <View className="flex-row items-center gap-2 py-2 pl-3"
            key={`${payment.from}:${payment.to}`}>
            <Text className={`${rowDetailText} flex-1`}>
              {names.get(payment.from)} pays {names.get(payment.to)} · {moneyDisplay(payment.amount, currency)}
            </Text>
            <TagActionButton label="Settle up" disabled={leaving} onPress={() => {
              const selectionId = selectPayment(id, { ...payment, balanceKey: currencyBalanceKey(nets) });
              router.push({ pathname: '/group/[id]/payment-edit', params: { id, selectionId } });
            }} />
          </View>)}
        </GroupRow>;
      })}
    </View>)}
  </>;
}

export default function GroupBalancesScreen() {
  const { group } = useGroupEntry();
  const router = useRouter();
  const focused = useIsFocused();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const ledger = group?.ledger;
  const balances = useMemo(() => ledgerBalances(ledger), [ledger]);
  if (!group) return <GroupMissing />;
  const id = group.id;
  const key = JSON.stringify([id, focused, [...balances].map(([currency, nets]) => [currency, currencyBalanceKey(nets)])]);

  return <GroupPage title="Balances" subtitle={group.name}>
    <TagButtonRow buttons={[{ label: 'Record payment', icon: 'plus', disabled: group.leaving,
      onPress: () => router.push({ pathname: '/group/[id]/payment-edit', params: { id } }) }]} />
    <GroupLedgerFeedback groupId={id} section="payments" />
    <BalanceSections key={key} id={id} balances={balances} roster={financialMembers(group)} leaving={group.leaving}
      focused={focused} expanded={expanded} toggle={row => setExpanded(current => {
        const next = new Set(current);
        if (next.has(row)) next.delete(row);
        else next.add(row);
        return next;
      })} />
  </GroupPage>;
}
