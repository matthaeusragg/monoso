import { IconSymbol } from '@/components/ui/icon-symbol';
import { useAppTheme } from '@/hooks/use-app-theme';
import { AccountButton, AccountText } from '@/components/account/account-page';
import { GroupPage, GroupPanel, useGroupAction, useGroups } from '@/components/groups/group-page';
import { className } from '@/constants/classNames';
import { groupScheme, groupSecrets } from '@/services/groups/credentials';
import { inviteLink } from '@/services/groups/links';
import { groupIdPattern, groupName, groupNameLimit, type Preview, type Selection } from '@/services/groups/model';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';
import TextInput from '@/components/elements/themed-text-input';

const endMessages: Partial<Record<Preview['status'], string>> = {
  accepted: 'This invitation has already been used.',
  expired: 'This invitation has expired.',
  full: 'This invitation has reached its join limit.',
  revoked: 'This invitation was revoked or replaced.',
  declined: 'This join request was declined.',
  withdrawn: 'This join request was withdrawn.',
  canceled: 'This join request was canceled because the selected member was removed.',
  removed: 'You no longer have access to this group.',
  unavailable: 'This invitation is unavailable. Check the link or ask a member for a fresh invitation.',
};

export default function GroupInviteScreen() {
  const params = useLocalSearchParams<{ incoming?: string; saved?: string; invalid?: string }>();
  const router = useRouter();
  const theme = useAppTheme();
  const groups = useGroups();
  const { busy, error, submit } = useGroupAction();
  const [input, setInput] = useState('');
  const [choice, setChoice] = useState('');
  const [name, setName] = useState('');
  const attempted = useRef<string>(undefined);
  const link = groups.cache.links.find(invite => invite.id === params.saved);
  const preview = link?.preview;
  const queued = link && groups.cache.queue.some(op =>
    op.kind === 'join' && op.groupId === link.groupId && op.inviteId === link.inviteId);
  const joined = preview?.status === 'member' && groups.groups.some(group => group.id === preview.groupId)
    ? preview.groupId : undefined;
  const feedback = link && groups.cache.feedback.findLast(issue => issue.linkId === link.id);

  const readIncoming = useEffectEvent((reference: string) => {
    void submit(async () => {
      const token = await groupSecrets.read('incoming', reference);
      if (!token) throw new Error('Open the invitation again to continue.');
      const saved = await groups.saveInvite(inviteLink(groupScheme, token));
      router.setParams({ saved, incoming: undefined, invalid: undefined });
      await groupSecrets.remove('incoming', reference).catch(() => {});
    });
  });

  useEffect(() => {
    if (!busy && groups.enabled && groups.loaded && params.incoming && groupIdPattern.test(params.incoming)
      && attempted.current !== params.incoming) {
      attempted.current = params.incoming;
      readIncoming(params.incoming);
    }
  }, [busy, groups.enabled, groups.loaded, params.incoming]);

  useEffect(() => {
    if (joined) router.replace({ pathname: '/group/[id]', params: { id: joined } });
  }, [joined, router]);

  function paste() {
    void submit(async () => {
      const saved = await groups.saveInvite(input);
      setInput('');
      setChoice('');
      setName('');
      router.setParams({ saved, invalid: undefined, incoming: undefined });
    });
  }

  function join() {
    if (!link || preview?.status !== 'available') return;
    void submit(async () => {
      const member = preview.members.find(entry => entry.id === choice);
      if (!member && !name.trim()) throw new Error('Choose an available member or add a new one.');
      const selection: Selection = member
        ? { memberId: member.id }
        : { newMember: { id: randomUUID(), name: groupName(name) } };
      await groups.enqueue({ kind: 'join', id: randomUUID(), groupId: link.groupId, inviteId: link.inviteId, selection });
    });
  }

  const problem = error || (!queued ? feedback?.message : '') ||
    (params.invalid ? 'This link is invalid or belongs to a different version of monoso.' : '');
  return <GroupPage title="Join via link" error={problem}>
    {groups.enabled && !link && !params.incoming && <>
      <TextInput className={className.input.textinput} accessibilityLabel="Invitation link" placeholder="Paste invitation link"
        value={input} onChangeText={setInput} autoCapitalize="none" autoCorrect={false} maxLength={300} />
      <AccountButton title="Open invitation" variant="primary" onPress={paste} disabled={!groups.loaded} busy={busy} />
    </>}
    {link && !preview && <AccountText>{groups.offline
      ? 'Invitation saved. Its first preview will load on reconnect.' : 'Invitation saved. Waiting for the first preview.'}</AccountText>}
    {link && queued && <AccountText>Your claim is saved on this device and will be confirmed when it syncs.</AccountText>}
    {link && !queued && preview?.status === 'available' && <GroupPanel title={preview.name}>
      <AccountText>{preview.requireApproval ? 'An active member needs to approve your request.' : 'Claim an existing member or add your own name.'}</AccountText>
      {preview.members.map(member => <Pressable key={member.id} accessibilityRole="radio" accessibilityState={{ checked: choice === member.id }}
        aria-checked={choice === member.id}
        className={`flex-row items-center justify-between p-3 rounded-xl border ${className.outline.control} ${className.surface.press} ${choice === member.id ? className.surface.selected : ''}`}
        onPress={() => { setChoice(member.id); setName(''); }}>
        <Text className={className.text.subheading2}>{member.name}</Text>
        {choice === member.id && <IconSymbol name="checkmark" size={20} color={theme.content.accent} />}
      </Pressable>)}
      <TextInput className={className.input.textinput} accessibilityLabel="Add name" placeholder="Add name"
        value={name} editable={!busy} maxLength={groupNameLimit} onChangeText={value => {
          setName(value);
          setChoice('');
        }} />
      <AccountButton title="Confirm claim" variant="primary" onPress={join} busy={busy}
        disabled={!name.trim() && !preview.members.some(member => member.id === choice)} />
    </GroupPanel>}
    {preview?.status === 'awaiting-approval' && <GroupPanel title={preview.request.groupName}>
      <AccountText>{`Awaiting approval · ${preview.request.name}`}</AccountText>
      <AccountText>Track or withdraw your request in Groups.</AccountText>
    </GroupPanel>}
    {preview && endMessages[preview.status] && <AccountText>{endMessages[preview.status]}</AccountText>}
    {link && !queued && preview?.status !== 'awaiting-approval' && preview?.status !== 'member' &&
      <AccountButton title="Remove saved link" busy={busy} onPress={() => void submit(async () => {
        await groups.removeInvite(link.id);
        router.setParams({ saved: undefined });
      })} />}
  </GroupPage>;
}
