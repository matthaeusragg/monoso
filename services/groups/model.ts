import type { Ledger, LedgerEdit } from './ledger';

export const groupNameLimit = 80;
export const groupIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const inviteTokenPattern = /^([0-9a-f-]{36})\.([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/;

export function groupName(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > groupNameLimit || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(name)) {
    throw new Error(`Enter a name between 1 and ${groupNameLimit} characters.`);
  }
  return name;
}

export type Person = { id: string; name: string };
export type Member = Person & {
  status: 'active' | 'name-only'; reserved?: boolean; accountUsername?: string | null; departed?: boolean;
};
export type InviteStatus = 'available' | 'full' | 'expired' | 'revoked';
export type InviteRequest = Person & { requestId: string };
export type Invite = {
  id: string;
  issuedBy: string;
  expiresAt: number;
  status: InviteStatus | 'pending-sync' | 'awaiting-approval' | 'accepted' | 'declined' | 'withdrawn';
  maxJoins?: number | null;
  joins?: number;
  requests?: InviteRequest[];
  request?: Person;
};

export type Change = {
  action: string;
  person?: Person;
  detail?: string;
  recordId?: string;
  occurredAt?: number;
};

export type Activity = {
  operation: string;
  order: number;
  savedAt: number;
  actor: Person;
  changes: Change[];
};

export type Group = {
  id: string;
  name: string;
  requireApproval: boolean;
  me: string;
  ownerId?: string;
  members: Member[];
  invites: Invite[];
  history: string;
  activity: Activity[];
  ledger?: Ledger;
  defaultCurrency?: string;
  formerMembers?: Person[];
};

export type JoinRequest = { groupId: string; groupName: string; inviteId: string; requestId?: string; name: string };

export function groupOwner({ members, ownerId }: {
  ownerId?: string; members: readonly { id: string; status: Member['status'] | 'former' }[];
}) {
  return (members.find(member => member.status === 'active' && member.id === ownerId)
    ?? members.find(member => member.status === 'active'))?.id;
}

export function memberStatus(member: Member, ownerId?: string) {
  return member.status === 'name-only' ? 'Name only' : member.id === ownerId ? 'Owner' : 'Active member';
}

export type Preview =
  | { status: 'available'; name: string; requireApproval: boolean; members: Person[] }
  | { status: 'member'; groupId: string }
  | { status: 'awaiting-approval'; request: JoinRequest }
  | { status: 'accepted' | 'full' | 'expired' | 'revoked' | 'declined' | 'withdrawn' | 'canceled' | 'unavailable' | 'removed' };

export type Selection = { memberId: string } | { newMember: Person };

type GroupEdit =
  | { kind: 'create'; name: string; member: Person }
  | { kind: 'rename-group'; name: string }
  | { kind: 'set-approval'; required: boolean }
  | { kind: 'add-member'; member: Person }
  | { kind: 'rename-member'; member: Person }
  | { kind: 'remove-member'; memberId: string }
  | { kind: 'transfer-owner'; memberId: string }
  | { kind: 'leave' }
  | { kind: 'issue' }
  | { kind: 'replace' | 'revoke'; inviteId: string }
  | { kind: 'approve' | 'decline'; inviteId: string; requestId?: string }
  | { kind: 'withdraw'; inviteId: string; requestId?: string }
  | ({ kind: 'edit-invite'; inviteId: string } & (
    { expiresAt: number; maxJoins?: number | null } | { expiresAt?: number; maxJoins: number | null }
  ))
  | { kind: 'join'; inviteId: string; selection: Selection }
  | LedgerEdit;

export type GroupOperation = GroupEdit & { id: string; groupId: string };
export type GroupSnapshot = { groups: Group[]; requests: JoinRequest[] };
export type HistoryCursor = { history: string; order: number };
