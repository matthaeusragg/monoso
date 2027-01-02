import { groupIdPattern, groupName, groupOwner, type Change, type Group, type GroupOperation, type InviteStatus, type JoinRequest, type Person, type Preview, type Selection } from '../../services/groups/model';
import { applyLedger, emptyLedger, ledgerBalances, LedgerError, memberNets, readLedgerEdit, type Ledger } from '../../services/groups/ledger';

export type Identity = { key: string; verified: boolean };
type HistoricalIdentity = { identity: string; attribution?: string };
type StoredMember = Person & {
  status: 'active' | 'name-only' | 'former'; identity?: string; attribution?: string;
  departed?: boolean; priorIdentities?: HistoricalIdentity[];
};
type StoredRequest = { person: Person; existing: boolean };
type InviteUse = {
  id: string;
  status: 'awaiting-approval' | 'accepted' | 'revoked' | 'declined' | 'withdrawn' | 'canceled';
  recipient?: string;
  personId?: string;
  existingSelection?: boolean;
  request?: StoredRequest;
};
type StoredInvite = {
  id: string;
  issuedBy: string;
  expiresAt: number;
  revoked: boolean;
  maxJoins: number | null;
  uses: InviteUse[];
};
type LegacyInvite = Pick<StoredInvite, 'id' | 'issuedBy' | 'expiresAt'> & {
  status: InviteUse['status'] | 'available';
  recipient?: string;
  recipientPersonId?: string;
  request?: StoredRequest;
};
export type GroupState = {
  id: string;
  name: string;
  requireApproval: boolean;
  ownerId?: string;
  members: StoredMember[];
  invites: StoredInvite[];
  ledger?: Ledger;
  defaultCurrency?: string;
};
export type SavedGroupState = Omit<GroupState, 'invites'> & { invites: (StoredInvite | LegacyInvite)[] };

export function readGroup(saved: SavedGroupState): GroupState {
  // Older snapshots stored one recipient directly on each link.
  return { ...saved, invites: saved.invites.map(invite => {
    if ('uses' in invite) return invite;
    const { id, issuedBy, expiresAt, status, recipient, recipientPersonId, request } = invite;
    const uses = status === 'available' || !recipient ? [] : [{
      id, status, recipient, personId: recipientPersonId, request,
    }];
    return { id, issuedBy, expiresAt, revoked: status === 'revoked', maxJoins: null, uses };
  }) };
}

export class GroupError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

function badOperation(): never {
  throw new GroupError(400, 'This group change is invalid.');
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) badOperation();
  return value as Record<string, unknown>;
}

function id(value: unknown): string {
  if (typeof value !== 'string' || !groupIdPattern.test(value)) badOperation();
  return value;
}

function name(value: unknown) {
  try {
    return groupName(value);
  } catch (error) {
    throw new GroupError(400, (error as Error).message);
  }
}

function person(value: unknown): Person {
  const input = record(value);
  return { id: id(input.id), name: name(input.name) };
}

export function readOperation(input: unknown): GroupOperation {
  const op = record(input);
  const keys = { id: id(op.id), groupId: id(op.groupId) };
  switch (op.kind) {
    case 'create': return { ...keys, kind: op.kind, name: name(op.name), member: person(op.member) };
    case 'rename-group': return { ...keys, kind: op.kind, name: name(op.name) };
    case 'set-approval':
      if (typeof op.required !== 'boolean') badOperation();
      return { ...keys, kind: op.kind, required: op.required };
    case 'add-member':
    case 'rename-member': return { ...keys, kind: op.kind, member: person(op.member) };
    case 'remove-member':
    case 'transfer-owner': return { ...keys, kind: op.kind, memberId: id(op.memberId) };
    case 'leave':
    case 'issue': return { ...keys, kind: op.kind };
    case 'replace':
    case 'revoke': return { ...keys, kind: op.kind, inviteId: id(op.inviteId) };
    case 'approve':
    case 'decline':
    case 'withdraw': return { ...keys, kind: op.kind, inviteId: id(op.inviteId),
      requestId: op.requestId === undefined ? undefined : id(op.requestId) };
    case 'edit-invite': {
      const inviteId = id(op.inviteId);
      const expiresAt = op.expiresAt;
      const maxJoins = op.maxJoins;
      if (expiresAt !== undefined && (typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt)
        || expiresAt <= 0 || expiresAt > 253402300799999)) badOperation();
      if (maxJoins !== undefined && maxJoins !== null
        && (typeof maxJoins !== 'number' || !Number.isSafeInteger(maxJoins) || maxJoins < 1)) badOperation();
      if (typeof expiresAt === 'number') return { ...keys, kind: op.kind, inviteId, expiresAt, maxJoins };
      if (maxJoins === undefined) badOperation();
      return { ...keys, kind: op.kind, inviteId, maxJoins };
    }
    case 'join': {
      const selection = record(op.selection);
      return { ...keys, kind: op.kind, inviteId: id(op.inviteId), selection: selection.memberId !== undefined
        ? { memberId: id(selection.memberId) } : { newMember: person(selection.newMember) } };
    }
    default: {
      try {
        const edit = readLedgerEdit(op);
        if (edit) return { ...keys, ...edit };
      } catch (error) {
        throw new GroupError(400, (error as Error).message);
      }
      return badOperation();
    }
  }
}

const active = (member: StoredMember) => member.status === 'active';
export const membership = (group: GroupState, key: string) => group.members.find(m => active(m) && m.identity === key);
type PendingUse = InviteUse & { recipient: string; request: StoredRequest };
const pending = (use: InviteUse): use is PendingUse =>
  use.status === 'awaiting-approval' && !!use.recipient && !!use.request;

function pendingFor(group: GroupState, key: string) {
  for (const invite of group.invites) {
    const use = invite.uses.filter(pending).find(entry => entry.recipient === key);
    if (use) return { invite, use };
  }
}

function reserved(group: GroupState, memberId: string) {
  return group.invites.flatMap(invite => invite.uses.filter(pending))
    .find(use => use.request.existing && use.request.person.id === memberId);
}

const label = ({ id, name }: Person): Person => ({ id, name });
const committedJoins = (invite: StoredInvite) => invite.uses.filter(use => use.status === 'accepted').length;
const occupiedSlots = (invite: StoredInvite) => committedJoins(invite) + invite.uses.filter(pending).length;

export function inviteStatus(invite: StoredInvite, now: number): InviteStatus {
  if (invite.revoked) return 'revoked';
  if (invite.expiresAt <= now) return 'expired';
  if (invite.maxJoins !== null && occupiedSlots(invite) >= invite.maxJoins) return 'full';
  return 'available';
}

const accessEnded = () => new GroupError(403, 'You no longer have access to this group.', 'access-ended');
const selectionTaken = () => new GroupError(409, 'That member is unavailable. Choose another member or add a new one.', 'selection-taken');
const inviteUnavailable = () => new GroupError(409, 'This invitation is no longer available.', 'invite-unavailable');
const requestResolved = () => new GroupError(409, 'This join request has already been resolved.');
const inviteLabel = (id: string) => `Invitation ${id.slice(0, 8)}`;

export function requestView(group: GroupState, key: string): JoinRequest | undefined {
  const found = pendingFor(group, key);
  if (!found) return;
  return { groupId: group.id, groupName: group.name, inviteId: found.invite.id, requestId: found.use.id,
    name: found.use.request.person.name };
}

export function groupView(group: GroupState, member: Person, now: number, usernames: ReadonlyMap<string, string>):
  Omit<Group, 'history' | 'activity'> {
  return {
    id: group.id, name: group.name, requireApproval: group.requireApproval, me: member.id, ownerId: groupOwner(group),
    ledger: group.ledger ?? emptyLedger,
    defaultCurrency: group.defaultCurrency,
    formerMembers: group.members.filter(m => m.status === 'former').map(label),
    members: group.members.flatMap(m => m.status === 'former' ? [] : [{
      ...label(m), status: m.status, reserved: !!reserved(group, m.id), departed: m.departed,
      accountUsername: m.status !== 'active' ? undefined
        : m.identity?.startsWith('guest:') ? null : m.identity ? usernames.get(m.identity) : undefined,
    }]),
    invites: group.invites.map(invite => ({
      id: invite.id, issuedBy: invite.issuedBy, expiresAt: invite.expiresAt, status: inviteStatus(invite, now),
      maxJoins: invite.maxJoins, joins: committedJoins(invite),
      requests: invite.uses.filter(pending).map(use => ({ ...label(use.request.person), requestId: use.id })),
    })),
  };
}

export function preview(group: GroupState | null, inviteId: string, key: string, now: number): Preview {
  const invite = group?.invites.find(i => i.id === inviteId);
  if (!group || !invite) return { status: 'unavailable' };
  const use = invite.uses.find(entry => entry.recipient === key);
  const member = membership(group, key);
  const status = inviteStatus(invite, now);
  if (member && (use?.status === 'accepted' || status === 'available')) return { status: 'member', groupId: group.id };
  if (use?.status === 'accepted') return { status: 'removed' };
  if (use && use.status !== 'awaiting-approval') return { status: use.status };
  if (status === 'available' || use?.status === 'awaiting-approval') {
    const request = requestView(group, key);
    if (request) return { status: 'awaiting-approval', request };
  }
  if (status !== 'available') return { status };
  return {
    status, name: group.name, requireApproval: group.requireApproval,
    members: group.members.filter(m => m.status === 'name-only' && !reserved(group, m.id)).map(label),
  };
}

type Mutation = { state: GroupState | null; actor: Person; changes: Change[] };

function changed(changes: Change[], action: string, person?: Person, detail?: string) {
  changes.push({ action, ...(person && { person: label(person) }), ...(detail !== undefined && { detail }) });
}

function resolve(use: InviteUse, status: Exclude<InviteUse['status'], 'awaiting-approval'>, changes: Change[]) {
  if (use.request) {
    const { person, existing } = use.request;
    changed(changes, { accepted: 'Approved join request', revoked: 'Canceled join request', canceled: 'Canceled join request',
      declined: 'Declined join request', withdrawn: 'Withdrew join request' }[status], person);
    if (existing) changed(changes, 'Released member reservation', person);
    delete use.request;
  }
  use.status = status;
}

function revoke(invite: StoredInvite, changes: Change[]) {
  for (const use of invite.uses.filter(pending)) resolve(use, 'revoked', changes);
  invite.revoked = true;
  changed(changes, 'Revoked invitation', undefined, inviteLabel(invite.id));
}

function depart(group: GroupState, member: StoredMember, changes: Change[], action: string, retainOnRoster = false) {
  const wasOwner = groupOwner(group) === member.id;
  member.status = retainOnRoster ? 'name-only' : 'former';
  member.departed = retainOnRoster || member.departed;
  changed(changes, action, member, retainOnRoster ? 'Kept on the roster with an open balance' : undefined);
  const successor = group.members.find(active);
  for (const invite of group.invites) {
    if (!invite.revoked && (!successor || invite.issuedBy === member.id)) revoke(invite, changes);
  }
  if (!successor) changed(changes, 'Closed the group');
  else if (wasOwner) {
    group.ownerId = successor.id;
    changed(changes, 'Transferred ownership', successor);
  }
  return !successor;
}

function usedMemberId(group: GroupState, memberId: string) {
  return group.members.some(m => m.id === memberId)
    || group.invites.some(invite => invite.uses.some(use => use.personId === memberId));
}

function selected(group: GroupState, selection: Selection): StoredRequest {
  if ('newMember' in selection) {
    if (usedMemberId(group, selection.newMember.id)) throw selectionTaken();
    return { person: selection.newMember, existing: false };
  }
  const member = group.members.find(m => m.id === selection.memberId);
  if (member?.status !== 'name-only' || reserved(group, member.id)) throw selectionTaken();
  return { person: label(member), existing: true };
}

function claim(group: GroupState, selection: StoredRequest, identity: string, attribution: string, changes: Change[]) {
  let member = group.members.find(m => m.id === selection.person.id);
  if (selection.existing) {
    if (member?.status !== 'name-only') throw selectionTaken();
  } else {
    if (member) throw selectionTaken();
    member = { ...selection.person, status: 'name-only' };
    group.members.push(member);
    changed(changes, 'Added name-only member', member);
  }
  if (member.identity?.startsWith('account:')) {
    (member.priorIdentities ??= []).push({ identity: member.identity, attribution: member.attribution });
  }
  member.status = 'active';
  member.identity = identity;
  member.attribution = attribution;
  delete member.departed;
  changed(changes, 'Claimed member', member);
  return member;
}

export function mutate(previous: GroupState | null, identity: Identity, op: GroupOperation, now: number): Mutation | null {
  const changes: Change[] = [];
  if (op.kind === 'create') {
    if (!identity.verified) throw new GroupError(403, 'Confirm your email to create a group.');
    if (previous) throw new GroupError(409, 'This group already exists.');
    const actor = op.member;
    changed(changes, 'Created the group', undefined, op.name);
    changed(changes, 'Joined as the first member', actor);
    return { actor, changes, state: { id: op.groupId, name: op.name, requireApproval: false, ownerId: actor.id,
      members: [{ ...actor, status: 'active', identity: identity.key, attribution: op.id }], invites: [] } };
  }
  if (!previous) throw op.kind === 'join' ? inviteUnavailable() : accessEnded();
  const group = structuredClone(previous);
  group.ownerId = groupOwner(group);
  const invite = 'inviteId' in op ? group.invites.find(i => i.id === op.inviteId) : undefined;
  const member = membership(group, identity.key);

  if (op.kind === 'join') {
    if (member || pendingFor(group, identity.key)) return null;
    if (!invite || inviteStatus(invite, now) !== 'available' || invite.uses.some(use => use.recipient === identity.key)) {
      throw inviteUnavailable();
    }
    const selection = selected(group, op.selection);
    const use: InviteUse = { id: op.id, recipient: identity.key, personId: selection.person.id, existingSelection: selection.existing,
      status: group.requireApproval ? 'awaiting-approval' : 'accepted' };
    invite.uses.push(use);
    if (group.requireApproval) {
      use.request = selection;
      changed(changes, 'Requested to join', selection.person, inviteLabel(invite.id));
      if (selection.existing) changed(changes, 'Reserved member for a claim', selection.person);
      return { state: group, actor: selection.person, changes };
    }
    const joined = claim(group, selection, identity.key, op.id, changes);
    changed(changes, 'Joined using invitation', joined, inviteLabel(invite.id));
    return { state: group, actor: label(joined), changes };
  }
  if (op.kind === 'withdraw') {
    const use = invite?.uses.filter(pending).find(entry => entry.recipient === identity.key
      && (op.requestId === undefined || entry.id === op.requestId));
    if (!use) throw requestResolved();
    const actor = use.request.person;
    resolve(use, 'withdrawn', changes);
    return { state: group, actor, changes };
  }
  if (!member) throw accessEnded();
  const actor = label(member);

  switch (op.kind) {
    case 'rename-group':
      group.name = op.name;
      changed(changes, 'Renamed the group', undefined, group.name);
      break;
    case 'set-approval':
      group.requireApproval = op.required;
      changed(changes, 'Changed who can join', undefined, op.required ? 'Require approval' : 'Anyone with an invite can join');
      break;
    case 'add-member':
      if (usedMemberId(group, op.member.id)) {
        throw new GroupError(409, 'This member already exists.');
      }
      group.members.push({ ...op.member, status: 'name-only' });
      changed(changes, 'Added name-only member', op.member);
      break;
    case 'rename-member': {
      const target = group.members.find(m => m.id === op.member.id);
      if (!target || (target.id !== member.id && target.status !== 'name-only')) {
        throw new GroupError(403, 'You can only rename yourself or a name-only member.');
      }
      target.name = op.member.name;
      changed(changes, 'Renamed member', target);
      const reservation = reserved(group, target.id);
      if (reservation?.request) {
        reservation.request.person.name = target.name;
        changed(changes, 'Updated reserved name on join request', target);
      }
      break;
    }
    case 'remove-member': {
      const target = group.members.find(m => m.id === op.memberId);
      if (!target || target.status === 'former' || target.id === member.id) {
        throw new GroupError(409, 'This member can no longer be removed.');
      }
      if (target.status === 'active') {
        if (member.id !== group.ownerId) throw new GroupError(403, 'Only the owner can remove active members.');
        depart(group, target, changes, 'Removed member');
      } else {
        if (memberNets(ledgerBalances(group.ledger), target.id).length) {
          throw new GroupError(409, 'Settle this member’s balance in every currency before removing them.', 'member-has-balance');
        }
        const reservation = reserved(group, target.id);
        if (reservation) resolve(reservation, 'canceled', changes);
        target.status = 'former';
        changed(changes, 'Removed name-only member', target);
      }
      break;
    }
    case 'transfer-owner': {
      if (member.id !== group.ownerId) throw new GroupError(403, 'Only the owner can transfer ownership.');
      const successor = group.members.find(entry => entry.id === op.memberId && active(entry));
      if (!successor || successor.id === member.id) throw new GroupError(409, 'Choose another active member.');
      group.ownerId = successor.id;
      changed(changes, 'Transferred ownership', successor);
      break;
    }
    case 'leave': {
      const retain = group.members.some(entry => entry.id !== member.id && active(entry))
        && memberNets(ledgerBalances(group.ledger), member.id).length > 0;
      const closed = depart(group, member, changes, 'Left the group', retain);
      return { state: closed ? null : group, actor, changes };
    }
    case 'replace':
      if (!invite || inviteStatus(invite, now) !== 'available') throw inviteUnavailable();
      revoke(invite, changes);
      // The new link has its own ID and starts its lifetime at confirmation.
      group.invites.push(newInvite(op.id, member.id, now, group));
      changed(changes, 'Issued replacement invitation', undefined, inviteLabel(op.id));
      break;
    case 'issue':
      group.invites.push(newInvite(op.id, member.id, now, group));
      changed(changes, 'Issued invitation', undefined, inviteLabel(op.id));
      break;
    case 'edit-invite':
      if (!invite || invite.revoked) throw inviteUnavailable();
      if (op.expiresAt !== undefined) {
        if (op.expiresAt <= now) throw new GroupError(400, 'Choose an invitation expiry in the future.');
        invite.expiresAt = op.expiresAt;
        changed(changes, 'Changed invitation expiry', undefined,
          `${inviteLabel(invite.id)} · ${new Date(op.expiresAt).toISOString()}`);
      }
      if (op.maxJoins !== undefined) {
        if (op.maxJoins !== null && op.maxJoins < occupiedSlots(invite)) {
          throw new GroupError(409, 'The join limit must cover joins already confirmed or awaiting approval.');
        }
        invite.maxJoins = op.maxJoins;
        changed(changes, 'Changed invitation join limit', undefined,
          `${inviteLabel(invite.id)} · ${op.maxJoins ?? 'Unlimited'}`);
      }
      break;
    case 'revoke':
      if (!invite || invite.revoked) throw inviteUnavailable();
      revoke(invite, changes);
      break;
    case 'approve':
    case 'decline': {
      const requests = invite?.uses.filter(pending) ?? [];
      // An older queued decision had only the invite ID. It is safe when
      // the original single-recipient request is still identifiable.
      const use = op.requestId === undefined ? requests.find(entry => entry.id === op.inviteId)
        : requests.find(entry => entry.id === op.requestId);
      if (!use) throw requestResolved();
      if (op.kind === 'approve') {
        if (membership(group, use.recipient)) throw new GroupError(409, 'This person is already a member.');
        claim(group, use.request, use.recipient, op.id, changes);
      }
      resolve(use, op.kind === 'approve' ? 'accepted' : 'declined', changes);
      break;
    }
    default: {
      try {
        const result = applyLedger(group, op, member.id, now);
        if (!result.changed.length) return null;
        group.ledger = result.ledger;
        group.defaultCurrency = result.defaultCurrency;
        changes.push(...result.changed);
      } catch (error) {
        if (error instanceof LedgerError) throw new GroupError(error.status, error.message, error.code);
        if (error instanceof Error) throw new GroupError(400, error.message);
        throw error;
      }
    }
  }
  return { state: group, actor, changes };
}

function newInvite(id: string, issuedBy: string, now: number, group: GroupState): StoredInvite {
  if (group.invites.some(invite => invite.id === id)) throw new GroupError(409, 'This invitation already exists.');
  return { id, issuedBy, expiresAt: now + 7 * 24 * 60 * 60 * 1000, revoked: false, maxJoins: null, uses: [] };
}

export function forgetIdentity(group: GroupState, key: string) {
  const attributions = new Set<string>();
  const changes: Change[] = [];
  const member = membership(group, key);
  const request = pendingFor(group, key)?.use;
  const requestPerson = request?.request.person;
  if (request) resolve(request, 'withdrawn', changes);
  const closed = member ? depart(group, member, changes, 'Left the group after account deletion') : false;
  for (const entry of group.members) {
    entry.priorIdentities = entry.priorIdentities?.filter(prior => {
      if (prior.identity !== key) return true;
      attributions.add(`${entry.id}:${prior.attribution ?? ''}`);
      return false;
    });
    if (entry.identity !== key) continue;
    attributions.add(`${entry.id}:${entry.attribution ?? ''}`);
    entry.name = 'Deleted member';
    delete entry.identity;
    const reservation = reserved(group, entry.id);
    if (reservation) reservation.request.person.name = entry.name;
  }
  // The recipient record survives request resolution so proposals from former
  // requesters can also be anonymized when they delete their account.
  for (const use of group.invites.flatMap(invite => invite.uses)) {
    if (use.recipient !== key) continue;
    delete use.recipient;
    // An existing name-only entry already has its own attribution. A claim
    // may delete the applicant's name without redacting its former holder.
    if (use.personId && use.existingSelection !== true) attributions.add(`${use.personId}:`);
    delete use.personId;
  }
  return { state: closed ? null : group, attributions, changes,
    actor: { id: member?.id ?? requestPerson?.id ?? group.id, name: 'Deleted member' } };
}
