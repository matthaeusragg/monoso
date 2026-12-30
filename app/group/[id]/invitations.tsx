import { AccountButton, AccountText } from '@/components/account/account-page';
import { TagButtonRow, type TagButton } from '@/components/containers/tag-button-row';
import DateTimePickerComponent from '@/components/elements/date-time-picker-component';
import { confirmGroupChange, groupDate, GroupMissing, GroupPage, useGroupAction, useGroupEntry } from '@/components/groups/group-page';
import { GroupRow } from '@/components/groups/group-row';
import { FloatingActionButton } from '@/components/navigation/floating-action-button';
import InputDialog from '@/components/input-dialogs/input-dialog';
import { className } from '@/constants/classNames';
import type { GroupOperation, Invite } from '@/services/groups/model';
import * as Clipboard from 'expo-clipboard';
import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';

const statusText: Record<Invite['status'], string> = {
  'pending-sync': 'Pending sync',
  available: 'Available',
  full: 'Join limit reached',
  'awaiting-approval': 'Awaiting approval',
  accepted: 'Accepted',
  expired: 'Expired',
  revoked: 'Revoked',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
};

function InviteSettingsDialog({ invite, groupId, onClose, enqueue }: {
  invite: Invite; groupId: string; onClose: () => void; enqueue: (operation: GroupOperation) => Promise<void>;
}) {
  const [expiry, setExpiry] = useState(() => new Date(invite.expiresAt).toISOString());
  const [limit, setLimit] = useState(invite.maxJoins?.toString() ?? '');
  const { busy, error, submit } = useGroupAction();

  function save() {
    void submit(async () => {
      const expiresAt = Date.parse(expiry);
      const input = limit.trim();
      const maxJoins = input ? Number(input) : null;
      if (maxJoins !== null && (!/^\d+$/.test(input) || !Number.isSafeInteger(maxJoins) || maxJoins < 1)) {
        throw new Error('Enter a positive whole number or leave the join limit blank.');
      }
      const editedLimit = maxJoins !== (invite.maxJoins ?? null);
      const action = { kind: 'edit-invite' as const, id: randomUUID(), groupId, inviteId: invite.id };
      if (expiresAt !== invite.expiresAt) {
        if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
          throw new Error('Choose an invitation expiry in the future.');
        }
        await enqueue({ ...action, expiresAt, ...(editedLimit && { maxJoins }) });
      } else if (editedLimit) {
        await enqueue({ ...action, maxJoins });
      }
      onClose();
    });
  }

  return <InputDialog visible title="Edit invitation" submitName="Save" onSubmit={save}
    onCancel={() => { if (!busy) onClose(); }}>
    <Text className={className.text.subheading}>Expires</Text>
    <DateTimePickerComponent timestamp={expiry} setTimestamp={setExpiry} />
    <Text className={className.text.subheading}>Maximum joins</Text>
    <TextInput className={className.input.textinput} accessibilityLabel="Maximum joins" placeholder="Unlimited"
      value={limit} onChangeText={setLimit} inputMode="numeric" editable={!busy} maxLength={16} />
    {!!error && <AccountText>{error}</AccountText>}
  </InputDialog>;
}

export default function GroupInvitationsScreen() {
  const { group, groups } = useGroupEntry();
  const { busy, error, submit } = useGroupAction();
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<Invite | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  if (!group) return <GroupMissing />;
  const groupId = group.id;
  const disabled = busy || group.leaving;

  function decide(kind: 'approve' | 'decline', inviteId: string, requestId: string) {
    setNotice('');
    void submit(() => groups.enqueue({ kind, id: randomUUID(), groupId, inviteId, requestId }));
  }

  function share(inviteId: string, copy: boolean) {
    setNotice('');
    void submit(async () => {
      const link = await groups.getShareLink(groupId, inviteId);
      if (copy) {
        if (!await Clipboard.setStringAsync(link)) throw new Error('Couldn’t copy the invitation. Try sharing it instead.');
        setNotice('Invitation link copied.');
      } else {
        await Share.share({ message: `Join ${group?.name} on monoso. Install monoso, then open this link or paste it into Join via link.\n\n${link}` });
      }
    });
  }

  return <GroupPage title="Invitations" subtitle={group.name} error={error} message={notice} floatingAction={
    <FloatingActionButton label="Create invitation" disabled={disabled}
      onPress={() => void submit(() => groups.enqueue({ kind: 'issue', id: randomUUID(), groupId }))} />
  }>
    {group.invites.length === 0 && <AccountText>New invitations expire after seven days and allow unlimited joins by default.</AccountText>}
    {[...group.invites].reverse().map(invite => {
      const status = (invite.status === 'available' || invite.status === 'full') && invite.expiresAt <= now
        ? 'expired' : invite.status;
      const available = status === 'available';
      const editable = status !== 'revoked' && status !== 'pending-sync';
      const requests = invite.requests ?? (invite.request ? [{ ...invite.request, requestId: invite.id }] : []);
      const actions: TagButton[] = [
        { label: 'Edit', icon: 'pencil', disabled, onPress: () => setEditing(invite) },
        {
          label: 'Revoke', icon: 'xmark.circle', destructive: true, disabled,
          onPress: () => confirmGroupChange('Revoke this invitation?', 'This link and its pending requests will be canceled when the change syncs.',
            'Revoke link', () => void submit(() => groups.enqueue({ kind: 'revoke', id: randomUUID(), groupId, inviteId: invite.id }))),
        },
      ];
      if (available) actions.unshift(
        { label: 'Share', icon: 'square.and.arrow.up', disabled, onPress: () => share(invite.id, false) },
        { label: 'Copy', icon: 'doc.on.doc', disabled, onPress: () => share(invite.id, true) },
      );
      return <GroupRow key={invite.id}>
        <Text className={className.text.subheading}>{`Invitation ${invite.id.slice(0, 8)}`}</Text>
        <AccountText>{statusText[status]} · Expires {groupDate(invite.expiresAt)}</AccountText>
        <AccountText>{invite.joins ?? 0} joined · {invite.maxJoins == null ? 'Unlimited joins' : `Limit ${invite.maxJoins}`}</AccountText>
        {editable && <TagButtonRow buttons={actions} />}
        {requests.map(request => {
          const pending = status === 'pending-sync' || groups.cache.queue.some(op =>
            (op.kind === 'approve' || op.kind === 'decline') && op.groupId === groupId && op.inviteId === invite.id
            && (op.requestId === undefined || op.requestId === request.requestId));
          return <View key={request.requestId} className="gap-2">
            <AccountText>{request.name} · {pending ? 'Pending sync' : 'Awaiting approval'}</AccountText>
            <AccountButton title="Approve request" disabled={disabled || pending} onPress={() => decide('approve', invite.id, request.requestId)} />
            <AccountButton title="Decline request" disabled={disabled || pending} onPress={() => decide('decline', invite.id, request.requestId)} />
          </View>;
        })}
      </GroupRow>;
    })}
    {editing && <InviteSettingsDialog invite={editing} groupId={groupId} enqueue={groups.enqueue} onClose={() => setEditing(null)} />}
  </GroupPage>;
}
