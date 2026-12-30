import { AccountButton, AccountText } from '@/components/account/account-page';
import CustomTextInput from '@/components/elements/custom-text-input';
import { confirmGroupChange, GroupMissing, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { balanceTone } from '@/components/groups/group-row';
import { className } from '@/constants/classNames';
import { useAccount } from '@/context/account-context';
import { ledgerBalances, memberNets } from '@/services/groups/ledger';
import { moneyDisplay } from '@/services/groups/money';
import { groupName, groupNameLimit, groupOwner, memberStatus } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

export default function GroupMemberScreen() {
  const { group, groups } = useGroupEntry();
  const { memberId } = useLocalSearchParams<{ memberId: string }>();
  const router = useRouter();
  const { user } = useAccount();
  const { busy, error, submit } = useGroupAction();
  const [name, setName] = useState<string>();
  if (!group) return <GroupMissing />;

  const id = group.id;
  function backToMembers() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/group/[id]/members', params: { id } });
  }

  const member = group.members.find(entry => entry.id === memberId);
  if (!member) return <GroupPage title="Member" onBack={backToMembers}>
    <AccountText>This member is no longer available.</AccountText>
  </GroupPage>;
  const currentName = member.name;
  const ownerId = groupOwner(group);
  const own = group.me === member.id;
  const owner = group.me === ownerId;
  const nameOnly = member.status === 'name-only';
  const disabled = busy || group.leaving;
  const accountUsername = member.accountUsername ?? (own ? user?.email.split('@')[0] : undefined);
  const balances = memberNets(ledgerBalances(group.ledger), member.id);

  return <GroupPage title={currentName} subtitle={memberStatus(member, ownerId)} error={error} onBack={backToMembers}>
    <View>
      <Text className={className.text.subheading}>Display name</Text>
      {(own || nameOnly) ? <CustomTextInput accessibilityLabel="Display name" value={name ?? currentName}
        editable={!disabled} maxLength={groupNameLimit} onChangeText={setName}
        onConfirm={() => submit(async () => {
          const next = groupName(name ?? currentName);
          if (next !== currentName) {
            await groups.enqueue({ kind: 'rename-member', id: randomUUID(), groupId: id, member: { id: member.id, name: next } });
          }
          setName(undefined);
        })} /> : <AccountText>{currentName}</AccountText>}
    </View>
    {!nameOnly && <View>
      <Text className={className.text.subheading}>Account username</Text>
      <AccountText>{accountUsername ?? (member.accountUsername === null ? 'Guest' : 'Unavailable until sync')}</AccountText>
    </View>}
    {!own && owner && !nameOnly && <AccountButton title="Transfer ownership" disabled={disabled}
      onPress={() => confirmGroupChange(`Transfer ownership to ${currentName}?`,
        'They will manage active membership and can transfer ownership again. You will stay an active member.',
        'Transfer ownership', () => void submit(() => groups.enqueue({
          kind: 'transfer-owner', id: randomUUID(), groupId: id, memberId: member.id,
        })))} />}
    {!!balances.length && <View>
      {balances.map(({ currency, amount }) => <Text key={currency} className={balanceTone(amount)}>
        {amount < 0n ? `Owes ${moneyDisplay(-amount, currency)}` : `Is owed ${moneyDisplay(amount, currency)}`}
      </Text>)}
      {nameOnly && <AccountText>Settle this member’s balance in every currency before removing them.</AccountText>}
    </View>}
    {!own && (owner || nameOnly) && !(nameOnly && balances.length) && <AccountButton title="Remove member" variant="destructive" disabled={disabled}
      onPress={() => confirmGroupChange(`Remove ${currentName}?`,
        nameOnly ? 'The name-only entry and any pending claim will be removed.'
          : `They will need a fresh invitation to return.${balances.length ? ' Their open balances will stay under their name.' : ''}`,
        'Remove member', () => void submit(async () => {
          await groups.enqueue({ kind: 'remove-member', id: randomUUID(), groupId: id, memberId: member.id });
          backToMembers();
        }))} />}
  </GroupPage>;
}
