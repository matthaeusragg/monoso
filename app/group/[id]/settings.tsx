import { AccountButton, AccountText } from '@/components/account/account-page';
import { CurrencyField } from '@/components/groups/currency-field';
import CustomTextInput from '@/components/elements/custom-text-input';
import StyledPicker from '@/components/elements/styled-picker';
import { confirmGroupChange, GroupMissing, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { className } from '@/constants/classNames';
import { balanceLabels, hasOpenBalances } from '@/services/groups/ledger';
import { moneyDisplay } from '@/services/groups/money';
import { groupName, groupNameLimit, groupOwner } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

export default function GroupSettingsScreen() {
  const { group, groups } = useGroupEntry();
  const { busy, error, submit } = useGroupAction();
  const { feedbackId } = useLocalSearchParams<{ feedbackId?: string }>();
  const [name, setName] = useState<string>();
  if (!group) return <GroupMissing />;
  const groupId = group.id;
  const currentName = group.name;
  const last = group.members.filter(member => member.status === 'active').length === 1;
  const disabled = busy || group.leaving;
  const transferNotice = groupOwner(group) === group.me ? ' Ownership passes to another active member.' : '';
  const feedback = groups.cache.feedback.find(item => item.id === feedbackId && item.ledgerDraft?.groupId === groupId);
  const savedCurrency = feedback?.ledgerDraft?.kind === 'set-currency' ? feedback.ledgerDraft.currency : undefined;
  const balances = balanceLabels(group.ledger, group.me, moneyDisplay);

  async function saveName() {
    return submit(async () => {
      const nextName = groupName(name ?? currentName);
      if (nextName !== currentName) await groups.enqueue({ kind: 'rename-group', id: randomUUID(), groupId, name: nextName });
      setName(undefined);
    });
  }

  return <GroupPage title="Settings" message={error || feedback?.message}>
    <View>
      <Text className={className.text.subheading}>Group name</Text>
      <CustomTextInput accessibilityLabel="Group name" value={name ?? group.name} onChangeText={setName}
        editable={!disabled} maxLength={groupNameLimit} onConfirm={saveName} />
    </View>
    <View>
      <CurrencyField label="Default expense currency" currency={savedCurrency ?? group.defaultCurrency ?? ''} disabled={disabled}
        onCurrency={next => void submit(async () => {
          if (next !== group.defaultCurrency) {
            await groups.enqueue({ kind: 'set-currency', id: randomUUID(), groupId, currency: next }, feedback?.id);
          } else if (feedback) await groups.dismissFeedback(feedback.id);
        })} />
      {!group.defaultCurrency && <AccountText>The first saved expense sets the default unless you choose one here.</AccountText>}
    </View>
    <View>
      <Text className={className.text.subheading}>Who can join</Text>
      <StyledPicker accessibilityLabel="Who can join" enabled={!disabled}
        selectedValue={group.requireApproval ? 'approval' : 'anyone'} onValueChange={value => {
          if (disabled || (value !== 'approval' && value !== 'anyone')) return;
          const required = value === 'approval';
          if (required !== group.requireApproval) {
            void submit(() => groups.enqueue({ kind: 'set-approval', id: randomUUID(), groupId, required }));
          }
        }}>
        <StyledPicker.Item label="Anyone with an invite can join" value="anyone" />
        <StyledPicker.Item label="Require approval" value="approval" />
      </StyledPicker>
    </View>
    <AccountButton title={group.leaving ? 'Leaving · Pending sync' : 'Leave group'} variant="destructive" disabled={disabled}
      onPress={() => confirmGroupChange('Leave this group?', last
        ? `You are the last active member. Leaving closes the group and retires its expenses, payments, activity, and invitations.${hasOpenBalances(group.ledger)
          ? ' The group still has open balances.' : ''}${balances.length ? `\n\n${balances.join('\n')}` : ''}`
        : `Links you issued will be revoked and their pending requests canceled.${transferNotice} If you have an open balance when this syncs, your entry stays on the roster as name-only. If you are the last active member then, the group closes.${balances.length
          ? `\n\n${balances.join('\n')}` : ''}`,
      'Leave group', () => void submit(() => groups.enqueue({ kind: 'leave', id: randomUUID(), groupId })))} />
  </GroupPage>;
}
