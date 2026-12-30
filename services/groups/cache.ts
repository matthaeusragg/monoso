import { applyLedger, emptyLedger, isLedgerEdit, ledgerBalances, memberNets, type ExpenseInput, type LedgerOperation } from './ledger';
import { groupOwner, type Activity, type Change, type Group, type GroupOperation, type GroupSnapshot, type HistoryCursor, type Person, type Preview } from './model';

export type SavedInvite = { id: string; groupId: string; inviteId: string; preview?: Preview };
export type QueuedGroupOperation = GroupOperation & { expenseDraft?: ExpenseInput };
export type GroupFeedback = {
  id: string; message: string; draft?: string; linkId?: string;
  ledgerDraft?: LedgerOperation & { groupId: string; expenseDraft?: ExpenseInput };
  code?: string;
};
export type GroupCache = GroupSnapshot & {
  queue: QueuedGroupOperation[];
  links: SavedInvite[];
  feedback: GroupFeedback[];
  shareKeys: string[];
  lastSyncedAt?: number;
  lastAttemptAt?: number;
};

export const emptyGroups: GroupCache = { groups: [], requests: [], queue: [], links: [], feedback: [], shareKeys: [] };
export const unsynced = (cache: GroupCache) => cache.queue.length > 0 || cache.links.some(link => !link.preview);

export function historyCursors(cache: GroupCache): Record<string, HistoryCursor> {
  return Object.fromEntries(cache.groups.map(group => [group.id, { history: group.history, order: group.activity[0]?.order ?? 0 }]));
}

export function reconcileGroups(cache: GroupCache, incoming: GroupSnapshot, acknowledged: Set<string>) {
  const previous = new Map(cache.groups.map(group => [group.id, group]));
  const groups = incoming.groups.map(group => {
    const old = previous.get(group.id);
    // A changed history ID means old entries may have been anonymized.
    if (!old || old.history !== group.history) return group;
    const oldestNew = group.activity.at(-1)?.order;
    const older = oldestNew === undefined ? old.activity : old.activity.filter(entry => entry.order < oldestNew);
    return { ...group, activity: [...group.activity, ...older] };
  });
  const active = new Set(groups.map(group => group.id));
  const lost = new Set(cache.groups.filter(group => !active.has(group.id)).map(group => group.id));
  return {
    ...cache, groups, requests: incoming.requests,
    queue: cache.queue.filter(op => !acknowledged.has(op.id) && !(lost.has(op.groupId) && isLedgerEdit(op))),
    feedback: cache.feedback.filter(item => !item.ledgerDraft || active.has(item.ledgerDraft.groupId)),
  };
}

export function draftInput(op: GroupOperation) {
  switch (op.kind) {
    case 'create': return `${op.name} · ${op.member.name}`;
    case 'rename-group': return op.name;
    case 'rename-member':
    case 'add-member': return op.member.name;
    case 'join': return 'newMember' in op.selection ? op.selection.newMember.name : undefined;
    case 'edit-invite': return [
      op.expiresAt === undefined ? undefined : new Date(op.expiresAt).toLocaleString(),
      op.maxJoins === undefined ? undefined : op.maxJoins === null ? 'Unlimited joins' : `Limit ${op.maxJoins}`,
    ].filter(Boolean).join(' · ');
  }
}

type LocalGroup = Group & { pending: boolean; pendingActivity: Activity[]; leaving?: boolean };
export function visibleGroups(cache: GroupCache): LocalGroup[] {
  const groups = new Map<string, LocalGroup>(cache.groups.map(group => [group.id, {
    ...group, ledger: group.ledger ?? emptyLedger, members: [...group.members], invites: [...group.invites], pending: false, pendingActivity: [],
  }]));
  const addActivity = (group: LocalGroup, op: GroupOperation, changes: Change[], actor?: Person) => {
    group.pendingActivity.unshift({
      operation: op.id, order: 0, savedAt: 0, changes,
      actor: actor ?? group.members.find(member => member.id === group.me) ?? { id: group.me, name: 'You' },
    });
  };
  for (const op of cache.queue) {
    if (op.kind === 'create') {
      if (groups.has(op.groupId)) continue;
      const group: LocalGroup = {
        id: op.groupId, name: op.name, requireApproval: false, me: op.member.id, ownerId: op.member.id, history: '',
        members: [{ ...op.member, status: 'active' }], invites: [], activity: [], pendingActivity: [], pending: true,
      };
      groups.set(group.id, group);
      addActivity(group, op, [{ action: 'Create group', detail: op.name }, { action: 'Join as the first member', person: op.member }]);
      continue;
    }
    const group = groups.get(op.groupId);
    if (!group || op.kind === 'join' || op.kind === 'withdraw' || group.leaving) continue;
    group.pending = true;
    const changes: Change[] = [];
    const actor = group.members.find(member => member.id === group.me);
    const changeInvite = (id: string, status: Group['invites'][number]['status']) => {
      group.invites = group.invites.map(invite => invite.id === id ? { ...invite, status } : invite);
    };

    switch (op.kind) {
      case 'rename-group':
        group.name = op.name;
        changes.push({ action: 'Rename group', detail: op.name });
        break;
      case 'set-approval':
        group.requireApproval = op.required;
        changes.push({ action: 'Change who can join', detail: op.required ? 'Require approval' : 'Anyone with an invite can join' });
        break;
      case 'add-member':
        group.members.push({ ...op.member, status: 'name-only' });
        changes.push({ action: 'Add name-only member', person: op.member });
        break;
      case 'rename-member':
        group.members = group.members.map(member => member.id === op.member.id ? { ...member, name: op.member.name } : member);
        changes.push({ action: 'Rename member', person: op.member });
        break;
      case 'remove-member': {
        const member = group.members.find(entry => entry.id === op.memberId);
        if (!member || (member.status === 'active' && groupOwner(group) !== group.me)) break;
        if (member.status === 'name-only' && memberNets(ledgerBalances(group.ledger), op.memberId).length) break;
        group.formerMembers = [...(group.formerMembers ?? []), { id: member.id, name: member.name }];
        group.members = group.members.filter(entry => entry.id !== op.memberId);
        group.invites = group.invites.map(invite => invite.issuedBy === op.memberId && invite.status !== 'revoked'
          ? { ...invite, status: 'pending-sync' }
          : invite);
        changes.push({ action: 'Remove member', person: member });
        break;
      }
      case 'transfer-owner': {
        const successor = group.members.find(entry => entry.id === op.memberId && entry.status === 'active');
        if (!successor || groupOwner(group) !== group.me) break;
        group.ownerId = successor.id;
        changes.push({ action: 'Transfer ownership', person: successor });
        break;
      }
      case 'leave':
        group.leaving = true;
        changes.push({ action: 'Leave group' });
        break;
      case 'replace':
        changeInvite(op.inviteId, 'pending-sync');
        changes.push({ action: 'Replace invitation' });
        group.invites.push({ id: op.id, issuedBy: group.me, expiresAt: 0, status: 'pending-sync' });
        break;
      case 'issue':
        changes.push({ action: 'Issue invitation' });
        group.invites.push({ id: op.id, issuedBy: group.me, expiresAt: 0, status: 'pending-sync' });
        break;
      case 'edit-invite':
        group.invites = group.invites.map(invite => invite.id === op.inviteId ? {
          ...invite, expiresAt: op.expiresAt ?? invite.expiresAt,
          maxJoins: op.maxJoins === undefined ? invite.maxJoins : op.maxJoins, status: 'pending-sync',
        } : invite);
        changes.push({ action: 'Edit invitation settings' });
        break;
      case 'revoke':
        changeInvite(op.inviteId, 'pending-sync');
        changes.push({ action: 'Revoke invitation' });
        break;
      case 'approve':
      case 'decline': {
        const invite = group.invites.find(entry => entry.id === op.inviteId);
        const request = invite?.requests?.find(item => item.requestId === op.requestId) ?? invite?.request;
        changes.push({ action: op.kind === 'approve' ? 'Approve join request' : 'Decline join request', person: request });
        break;
      }
      default: {
        try {
          // Suggested payments are checked against the current results before
          // submission and checked again under the server's group write lock.
          const result = applyLedger({ ...group, members: financialMembers(group) }, op, group.me, 0, () => {});
          group.ledger = result.ledger;
          group.defaultCurrency = result.defaultCurrency;
          changes.push(...result.changed);
        } catch {
          // Keep the queued input for the server to accept or reject. A
          // change that cannot apply to the cached roster has no local effect.
        }
      }
    }
    if (changes.length) addActivity(group, op, changes, actor);
  }
  return [...groups.values()];
}

export function financialMembers(group: Group) {
  return [...group.members, ...(group.formerMembers ?? []).map(member => ({ ...member, status: 'former' as const }))];
}
