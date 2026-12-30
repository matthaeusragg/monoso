/** @jest-environment ./__tests__/support/postgres-environment.cjs */

import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, test } from '@jest/globals';
import type { PGlite } from '@electric-sql/pglite';
import { Pool, type PoolClient } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import accountServer from '../server/account';
import { balanceLabels, ledgerBalances, type ExpenseInput, type PaymentInput } from '../services/groups/ledger';
import type { GroupOperation, GroupSnapshot, Preview } from '../services/groups/model';

const owner = { id: randomUUID(), email: 'owner@example.test', emailVerified: true };
const unverified = { id: randomUUID(), email: 'unverified@example.test', emailVerified: false };
const ownerCookie = 'neon-auth.session_token=owner';
const otherCookie = 'neon-auth.session_token=unverified';
const guest = { guest: 'ab'.repeat(32) };
const visitor = { guest: 'cd'.repeat(32) };
const env = { ...process.env };
declare const openGroupTestDatabase: () => Promise<PGlite>;
let db: PGlite;

beforeAll(async () => {
  db = await openGroupTestDatabase();
  await db.exec('CREATE SCHEMA neon_auth; CREATE TABLE neon_auth."user" (id uuid PRIMARY KEY, email text NOT NULL)');
  await db.exec(readFileSync('server/account/schema.sql', 'utf8'));
  const migration = readFileSync('server/groups/schema.sql', 'utf8');
  await db.exec(migration);
  await db.exec(migration);
});

beforeEach(async () => {
  await db.exec('TRUNCATE monoso.groups, monoso.group_operations, monoso.group_activity, monoso.deletions, neon_auth."user" CASCADE');
  await db.query('INSERT INTO neon_auth."user" VALUES ($1, $2), ($3, $4)', [owner.id, owner.email, unverified.id, unverified.email]);
  let clientReady = Promise.resolve();
  const query = async (sql: string, inputs?: unknown[]) => {
    const result = await db.query(sql, inputs);
    return { ...result, rowCount: result.rows.length || result.affectedRows || 0 };
  };
  jest.spyOn(Pool.prototype, 'connect').mockImplementation(async () => {
    const ready = clientReady;
    let release!: () => void;
    clientReady = new Promise(resolve => { release = resolve; });
    await ready;
    return { query, release } as unknown as PoolClient;
  });
  jest.spyOn(Pool.prototype, 'query').mockImplementation(
    query as typeof Pool.prototype.query,
  );
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).startsWith('https://console.neon.tech/')) {
      await db.query('DELETE FROM neon_auth."user" WHERE id = $1', [owner.id]);
      return Response.json({ ok: true });
    }
    const cookie = (init?.headers as Record<string, string>)?.Cookie;
    if (String(url).endsWith('/sign-in/email')) {
      return Response.json({ user: owner }, { headers: { 'Set-Cookie': ownerCookie } });
    }
    if (String(url).endsWith('/sign-out')) return Response.json({ ok: true });
    if (cookie === ownerCookie) return Response.json({ user: owner });
    if (cookie === otherCookie) return Response.json({ user: unverified });
    return Response.json({}, { status: 401 });
  });
  process.env.NEON_AUTH_BASE_URL = 'https://auth.example.test';
  process.env.MONOSO_GROUP_INVITE_KEY = 'de'.repeat(32);
  process.env.MONOSO_NEON_API_KEY = 'test-key';
  process.env.MONOSO_NEON_PROJECT_ID = 'test-project';
  process.env.NEON_BRANCH_ID = 'test-branch';
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...env };
});
afterAll(() => db?.close());

type Auth = { guest: string } | string;
type Edit = GroupOperation extends infer Op ? Op extends GroupOperation ? Omit<Op, 'id' | 'groupId'> : never : never;

function post(path: string, auth: Auth, body: object = {}) {
  return accountServer.fetch(new Request(`https://account.example.test/${path}`, {
    method: 'POST',
    headers: typeof auth === 'string' ? { Authorization: `Bearer ${auth}` } : {},
    body: JSON.stringify(typeof auth === 'string' ? body : { ...body, ...auth }),
  }));
}

const operation = (groupId: string, edit: Edit, id = randomUUID()): GroupOperation => ({ ...edit, groupId, id });
const change = (auth: Auth, op: GroupOperation, invite?: string) => post('group-change', auth, { operation: op, invite });
const snapshot = async (auth: Auth, history?: object) =>
  await (await post('groups', auth, { history })).json() as GroupSnapshot & { shareTokens: Record<string, string> };
const invitePreview = async (auth: Auth, invite: string) =>
  await (await post('group-preview', auth, { invite })).json() as Preview;

async function createGroup() {
  const id = randomUUID();
  const member = { id: randomUUID(), name: 'Owner History' };
  const create = operation(id, { kind: 'create', name: 'Trip', member });
  expect((await change(ownerCookie, create)).status).toBe(200);
  return { id, member, create };
}

async function makeInvite(groupId: string, auth: Auth = ownerCookie) {
  const issue = operation(groupId, { kind: 'issue' });
  expect((await change(auth, issue)).status).toBe(200);
  const token = (await snapshot(auth)).shareTokens[`${groupId}.${issue.id}`];
  expect(token).toContain(issue.id);
  return { id: issue.id, token };
}

test('creation requires a current verified session and provides deduplicated ordered activity', async () => {
  const create = operation(randomUUID(), { kind: 'create', name: '  Trip  ', member: { id: randomUUID(), name: 'Owner' } });
  expect((await change(guest, create)).status).toBe(403);
  expect((await change(otherCookie, create)).status).toBe(403);
  expect((await change('neon-auth.session_token=expired', create)).status).toBe(401);
  expect((await post('groups', 'invalid', guest)).status).toBe(401);
  expect((await change(ownerCookie, create)).status).toBe(200);
  const later = operation(create.groupId, { kind: 'rename-group', name: 'Later' });
  expect((await change(ownerCookie, later)).status).toBe(200);
  expect((await change(ownerCookie, create)).status).toBe(200);
  const { groups } = await snapshot(ownerCookie);
  expect(groups[0].name).toBe('Later');
  expect(groups[0].activity.map(entry => entry.order)).toEqual([2, 1]);
  expect(groups[0].activity[1].changes).toHaveLength(2);
  expect((await snapshot(guest)).groups).toEqual([]);
  expect((await snapshot(ownerCookie, { [create.groupId]: { history: groups[0].history, order: 2 } })).groups[0].activity)
    .toEqual([]);
});

test('an invite preview is limited, a competing stale claim leaves the second link usable, and unverified members can join', async () => {
  const { id } = await createGroup();
  const member = { id: randomUUID(), name: 'Friend' };
  await change(ownerCookie, operation(id, { kind: 'add-member', member }));
  const first = await makeInvite(id);
  const second = await makeInvite(id);
  expect(await invitePreview(guest, first.token)).toEqual({
    status: 'available', name: 'Trip', requireApproval: false, members: [member],
  });
  const a = operation(id, { kind: 'join', inviteId: first.id, selection: { memberId: member.id } });
  const b = operation(id, { kind: 'join', inviteId: second.id, selection: { memberId: member.id } });
  const [accepted, lost] = await Promise.all([change(guest, a, first.token), change(otherCookie, b, second.token)]);
  expect(accepted.status).toBe(200);
  expect(lost.status).toBe(409);
  expect(await lost.json()).toMatchObject({ code: 'selection-taken' });
  expect(await invitePreview(guest, first.token)).toEqual({ status: 'member', groupId: id });
  expect(await invitePreview(visitor, first.token)).toMatchObject({ status: 'available', members: [] });
  expect(await invitePreview(otherCookie, second.token)).toMatchObject({ status: 'available', members: [] });
  const newMember = { id: randomUUID(), name: 'Another Friend' };
  expect((await change(otherCookie, operation(id, { kind: 'join', inviteId: second.id, selection: { newMember } }), second.token)).status).toBe(200);
  expect((await change(guest, a, first.token)).status).toBe(200);
  const [{ activity, members, me }] = (await snapshot(guest)).groups;
  expect(me).toBe(member.id);
  expect(members.filter(entry => entry.status === 'active')).toHaveLength(3);
  expect(activity.filter(entry => entry.operation === a.id)).toHaveLength(1);
  expect(JSON.stringify(activity)).not.toContain(first.token);
  const unused = await makeInvite(id, guest);
  expect(await invitePreview(guest, unused.token)).toEqual({ status: 'member', groupId: id });
  expect(await invitePreview(visitor, unused.token)).toMatchObject({ status: 'available' });
});

test('approval reserves an entry, expires only unused links, and revocation and withdrawal release reserved entries', async () => {
  const { id } = await createGroup();
  const member = { id: randomUUID(), name: 'Friend' };
  await change(ownerCookie, operation(id, { kind: 'set-approval', required: true }));
  await change(ownerCookie, operation(id, { kind: 'add-member', member }));

  const ask = async () => {
    const invite = await makeInvite(id);
    const claim = operation(id, { kind: 'join', inviteId: invite.id, selection: { memberId: member.id } });
    expect((await change(guest, claim, invite.token)).status).toBe(200);
    expect((await snapshot(guest)).groups).toEqual([]);
    expect((await snapshot(guest)).requests).toEqual([{ groupId: id, groupName: 'Trip', inviteId: invite.id, requestId: claim.id, name: member.name }]);
    expect((await snapshot(ownerCookie)).groups[0].members[1].reserved).toBe(true);
    return { ...invite, requestId: claim.id };
  };

  let invite = await ask();
  expect((await change(visitor, operation(id, { kind: 'approve', inviteId: invite.id, requestId: invite.requestId }))).status).toBe(403);
  expect((await change(ownerCookie, operation(id, { kind: 'revoke', inviteId: invite.id }))).status).toBe(200);
  expect(await invitePreview(guest, invite.token)).toEqual({ status: 'revoked' });
  expect((await snapshot(ownerCookie)).groups[0].members[1].reserved).toBe(false);

  invite = await ask();
  expect((await change(guest, operation(id, { kind: 'withdraw', inviteId: invite.id, requestId: invite.requestId }))).status).toBe(200);
  expect(await invitePreview(guest, invite.token)).toEqual({ status: 'withdrawn' });
  invite = await ask();
  expect((await change(ownerCookie, operation(id, { kind: 'decline', inviteId: invite.id, requestId: invite.requestId }))).status).toBe(200);
  expect(await invitePreview(guest, invite.token)).toEqual({ status: 'declined' });
  invite = await ask();
  const unused = await makeInvite(id);
  await db.query(`UPDATE monoso.groups SET state = jsonb_set(state, '{invites}', (
    SELECT jsonb_agg(entry || '{"expiresAt": 1}' ORDER BY position)
    FROM jsonb_array_elements(state->'invites') WITH ORDINALITY AS i(entry, position)
  )) WHERE id = $1`, [id]);
  expect(await invitePreview(visitor, unused.token)).toEqual({ status: 'expired' });
  expect(await invitePreview(guest, invite.token)).toMatchObject({ status: 'awaiting-approval' });
  await change(ownerCookie, operation(id, { kind: 'set-approval', required: false }));
  expect((await change(ownerCookie, operation(id, { kind: 'approve', inviteId: invite.id, requestId: invite.requestId }))).status).toBe(200);
  expect(await invitePreview(guest, invite.token)).toEqual({ status: 'member', groupId: id });

  const reservedMember = { id: randomUUID(), name: 'Reserved' };
  await change(guest, operation(id, { kind: 'set-approval', required: true }));
  await change(guest, operation(id, { kind: 'add-member', member: reservedMember }));
  const reservedInvite = await makeInvite(id, guest);
  await change(visitor, operation(id, { kind: 'join', inviteId: reservedInvite.id,
    selection: { memberId: reservedMember.id } }), reservedInvite.token);
  await change(guest, operation(id, { kind: 'remove-member', memberId: reservedMember.id }));
  expect((await snapshot(visitor)).requests).toEqual([]);
  expect(await invitePreview(visitor, reservedInvite.token)).toEqual({ status: 'canceled' });
  expect(await invitePreview(otherCookie, reservedInvite.token)).toMatchObject({ status: 'available', members: [] });
  expect((await change(guest, operation(id, { kind: 'add-member', member: reservedMember }))).status).toBe(409);
});

test('last valid commits win per field, lost responses deduplicate, and access ends after removal', async () => {
  const { id, member } = await createGroup();
  const invite = await makeInvite(id);
  const person = { id: randomUUID(), name: 'Guest' };
  await change(guest, operation(id, { kind: 'join', inviteId: invite.id, selection: { newMember: person } }), invite.token);
  const olderDeviceEdit = operation(id, { kind: 'rename-group', name: 'Later commit' });
  const earlierCommit = operation(id, { kind: 'rename-group', name: 'Earlier commit' });
  await change(ownerCookie, earlierCommit);
  await change(guest, operation(id, { kind: 'set-approval', required: true }));
  await change(guest, olderDeviceEdit);
  await change(ownerCookie, earlierCommit);

  const state = (await snapshot(ownerCookie)).groups[0];
  expect(state).toMatchObject({ name: 'Later commit', requireApproval: true });
  expect(state.activity.filter(entry => [olderDeviceEdit.id, earlierCommit.id].includes(entry.operation))
    .map(entry => entry.changes[0].detail)).toEqual(['Later commit', 'Earlier commit']);

  const outgoing = await makeInvite(id, guest);
  await change(visitor, operation(id, { kind: 'join', inviteId: outgoing.id,
    selection: { newMember: { id: randomUUID(), name: 'Visitor' } } }), outgoing.token);
  await change(ownerCookie, operation(id, { kind: 'remove-member', memberId: person.id }));
  expect(await invitePreview(guest, invite.token)).toEqual({ status: 'removed' });
  expect((await snapshot(guest)).groups).toEqual([]);
  expect((await snapshot(visitor)).requests).toEqual([]);
  expect((await change(guest, operation(id, { kind: 'rename-group', name: 'Rejected' }))).status).toBe(403);
  const remaining = (await snapshot(ownerCookie)).groups[0];
  expect(remaining.members.map(entry => entry.id)).toEqual([member.id]);
  expect(remaining.activity[0].changes.map(entry => entry.action)).toEqual([
    'Removed member', 'Canceled join request', 'Revoked invitation',
  ]);
});

test('an activity write failure rolls back the edit and receipt together', async () => {
  const { id } = await createGroup();
  const rename = operation(id, { kind: 'rename-group', name: 'New name' });
  await db.exec('ALTER TABLE monoso.group_activity ADD CONSTRAINT test_fail_activity CHECK (event_order <> 2)');
  try {
    expect((await change(ownerCookie, rename)).status).toBe(503);
    const group = (await snapshot(ownerCookie)).groups[0];
    expect(group.name).toBe('Trip');
    expect(group.activity).toHaveLength(1);
  } finally {
    await db.exec('ALTER TABLE monoso.group_activity DROP CONSTRAINT test_fail_activity');
  }
  expect((await change(ownerCookie, rename)).status).toBe(200);
  expect((await snapshot(ownerCookie)).groups[0].activity[0].operation).toBe(rename.id);
});

test('deletion confirms closure, revokes links, and refreshes previously cached history without account names', async () => {
  const shared = await createGroup();
  const solo = await createGroup();
  const join = await makeInvite(shared.id);
  const issued = await makeInvite(shared.id);
  await change(guest, operation(shared.id, { kind: 'join', inviteId: join.id,
    selection: { newMember: { id: randomUUID(), name: 'Remaining Guest' } } }), join.token);
  await change(ownerCookie, operation(shared.id, { kind: 'rename-member',
    member: { id: shared.member.id, name: 'Later Owner Name' } }));
  const [previous] = (await snapshot(guest)).groups;
  const deletion = { operation: randomUUID(), password: 'testing-only' };

  expect(await (await post('delete', ownerCookie, deletion)).json()).toEqual({ status: 'group-closure-confirmation-required' });
  expect((await snapshot(ownerCookie)).groups).toHaveLength(2);
  expect(await (await post('delete', ownerCookie, { ...deletion, allowGroupClosure: true })).json()).toEqual({ status: 'deleted' });
  expect(await (await post('delete', ownerCookie, deletion)).json()).toEqual({ status: 'deleted' });
  const [surviving] = (await snapshot(guest, { [shared.id]: { history: previous.history, order: previous.activity[0].order } })).groups;
  expect(surviving.history).not.toBe(previous.history);
  expect(surviving.ownerId).toBe(surviving.me);
  expect(surviving.activity.length).toBeGreaterThan(previous.activity.length);
  expect(JSON.stringify(surviving)).not.toMatch(/Owner History|Later Owner Name/);
  expect(await invitePreview(visitor, issued.token)).toEqual({ status: 'revoked' });
  const closure = await db.query('SELECT state, closed_by_operation FROM monoso.groups WHERE id = $1', [solo.id]);
  expect(closure.rows[0]).toEqual({ state: null, closed_by_operation: deletion.operation });
  expect((await db.query('SELECT 1 FROM monoso.group_activity WHERE group_id = $1', [solo.id])).rows).toEqual([]);
});

test('one invite admits multiple members and applies field edits without changing its link', async () => {
  const { id } = await createGroup();
  const link = await makeInvite(id);
  const group = (await snapshot(ownerCookie)).groups[0];
  const initial = group.invites[0];
  expect(initial.maxJoins).toBeNull();
  expect(initial.expiresAt - group.activity[0].savedAt).toBe(7 * 24 * 60 * 60 * 1000);

  const first = operation(id, { kind: 'join', inviteId: link.id,
    selection: { newMember: { id: randomUUID(), name: 'First join' } } });
  expect((await change(guest, first, link.token)).status).toBe(200);
  expect((await change(guest, first, link.token)).status).toBe(200);
  expect(await invitePreview(visitor, link.token)).toMatchObject({ status: 'available' });

  const movedExpiry = initial.expiresAt + 86_400_000;
  expect((await change(ownerCookie, operation(id, { kind: 'edit-invite', inviteId: link.id, expiresAt: movedExpiry }))).status).toBe(200);
  expect((await change(ownerCookie, operation(id, { kind: 'edit-invite', inviteId: link.id, maxJoins: 1 }))).status).toBe(200);
  expect(await invitePreview(visitor, link.token)).toEqual({ status: 'full' });
  expect((await snapshot(ownerCookie)).groups[0].invites[0]).toMatchObject({ maxJoins: 1, expiresAt: movedExpiry, joins: 1 });
  expect((await change(ownerCookie, operation(id, { kind: 'edit-invite', inviteId: link.id, maxJoins: null }))).status).toBe(200);
  expect((await snapshot(ownerCookie)).shareTokens[`${id}.${link.id}`]).toBe(link.token);
  const another = operation(id, { kind: 'join', inviteId: link.id,
    selection: { newMember: { id: randomUUID(), name: 'Second join' } } });
  expect((await change(visitor, another, link.token)).status).toBe(200);
  expect((await snapshot(ownerCookie)).groups[0].invites[0]).toMatchObject({ maxJoins: null, joins: 2, status: 'available' });
});

test('one link can reserve separate requests and release capacity per request', async () => {
  const { id } = await createGroup();
  const link = await makeInvite(id);
  await change(ownerCookie, operation(id, { kind: 'edit-invite', inviteId: link.id, maxJoins: 2 }));
  await change(ownerCookie, operation(id, { kind: 'set-approval', required: true }));
  const first = operation(id, { kind: 'join', inviteId: link.id,
    selection: { newMember: { id: randomUUID(), name: 'First request' } } });
  const second = operation(id, { kind: 'join', inviteId: link.id,
    selection: { newMember: { id: randomUUID(), name: 'Second request' } } });
  const third = operation(id, { kind: 'join', inviteId: link.id,
    selection: { newMember: { id: randomUUID(), name: 'Third request' } } });

  expect((await change(guest, first, link.token)).status).toBe(200);
  const raced = await Promise.all([change(visitor, second, link.token), change(otherCookie, third, link.token)]);
  expect(raced.map(response => response.status).sort()).toEqual([200, 409]);
  const secondAuth = raced[0].status === 200 ? visitor : otherCookie;
  const secondRequest = raced[0].status === 200 ? second : third;
  const waitingAuth = raced[0].status === 200 ? otherCookie : visitor;
  const waitingRequest = raced[0].status === 200 ? third : second;
  const full = (await snapshot(ownerCookie)).groups[0].invites[0];
  expect(full.status).toBe('full');
  expect(full.requests?.map(request => request.requestId)).toEqual([first.id, secondRequest.id]);
  expect(await invitePreview(waitingAuth, link.token)).toEqual({ status: 'full' });
  expect((await change(ownerCookie, operation(id, { kind: 'edit-invite', inviteId: link.id, maxJoins: 1 }))).status).toBe(409);

  await change(ownerCookie, operation(id, { kind: 'decline', inviteId: link.id, requestId: first.id }));
  expect(await invitePreview(guest, link.token)).toEqual({ status: 'declined' });
  expect(await invitePreview(secondAuth, link.token)).toMatchObject({ status: 'awaiting-approval', request: { requestId: secondRequest.id } });
  expect(await invitePreview(waitingAuth, link.token)).toMatchObject({ status: 'available' });
  expect((await change(waitingAuth, waitingRequest, link.token)).status).toBe(200);
  expect((await change(ownerCookie, operation(id, { kind: 'approve', inviteId: link.id, requestId: secondRequest.id }))).status).toBe(200);
  expect((await snapshot(ownerCookie)).groups[0].invites[0]).toMatchObject({
    joins: 1, requests: [{ requestId: waitingRequest.id }], status: 'full',
  });
  await change(ownerCookie, operation(id, { kind: 'revoke', inviteId: link.id }));
  expect(await invitePreview(secondAuth, link.token)).toEqual({ status: 'member', groupId: id });
  expect(await invitePreview(waitingAuth, link.token)).toEqual({ status: 'revoked' });
});

test('ownership transfers to an active member, limits removals, and passes on departure', async () => {
  const { id, member: creator } = await createGroup();
  const link = await makeInvite(id);
  const person = { id: randomUUID(), name: 'Guest member' };
  const entry = { id: randomUUID(), name: 'Name only' };
  const other = { id: randomUUID(), name: 'Account member' };
  await change(guest, operation(id, { kind: 'join', inviteId: link.id, selection: { newMember: person } }), link.token);
  await change(otherCookie, operation(id, { kind: 'join', inviteId: link.id, selection: { newMember: other } }), link.token);
  await change(ownerCookie, operation(id, { kind: 'add-member', member: entry }));
  const original = (await snapshot(guest)).groups[0];
  expect(original.ownerId).toBe(creator.id);
  expect(original.members).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: creator.id, accountUsername: owner.email.split('@')[0] }),
    expect.objectContaining({ id: person.id, accountUsername: null }),
  ]));
  expect(JSON.stringify(original)).not.toContain(owner.email);
  expect((await change(guest, operation(id, { kind: 'remove-member', memberId: other.id }))).status).toBe(403);
  expect((await change(guest, operation(id, { kind: 'transfer-owner', memberId: other.id }))).status).toBe(403);
  expect((await change(ownerCookie, operation(id, { kind: 'transfer-owner', memberId: entry.id }))).status).toBe(409);
  expect((await change(guest, operation(id, { kind: 'remove-member', memberId: entry.id }))).status).toBe(200);

  const transfer = operation(id, { kind: 'transfer-owner', memberId: person.id });
  expect((await change(ownerCookie, transfer)).status).toBe(200);
  expect((await change(ownerCookie, transfer)).status).toBe(200);
  const transferred = (await snapshot(guest)).groups[0];
  expect(transferred.ownerId).toBe(person.id);
  expect(transferred.activity.filter(event => event.operation === transfer.id)).toHaveLength(1);
  expect((await change(ownerCookie, operation(id, { kind: 'remove-member', memberId: other.id }))).status).toBe(403);
  expect((await change(guest, operation(id, { kind: 'leave' }))).status).toBe(200);
  expect((await snapshot(otherCookie)).groups[0].ownerId).toBe(creator.id);
});

test('preserves legacy invitation claims and reconciles queued legacy approval decisions', async () => {
  const { id, member: creator } = await createGroup();
  const link = await makeInvite(id);
  const person = { id: randomUUID(), name: 'Legacy requester' };
  await change(ownerCookie, operation(id, { kind: 'set-approval', required: true }));
  await change(guest, operation(id, { kind: 'join', inviteId: link.id, selection: { newMember: person } }), link.token);
  // A device can have queued the decision before the reusable-invite format existed.
  await db.query(`UPDATE monoso.groups SET state = (state - 'ownerId') || jsonb_build_object('invites', (
    SELECT jsonb_agg((invite - 'uses' - 'maxJoins' - 'revoked') || jsonb_build_object(
      'recipient', use->'recipient', 'recipientPersonId', use->'personId', 'status', use->'status', 'request', use->'request'))
    FROM jsonb_array_elements(state->'invites') i(invite), LATERAL (SELECT invite->'uses'->0 AS use) u
  )) WHERE id = $1`, [id]);
  expect((await snapshot(ownerCookie)).groups[0].ownerId).toBe(creator.id);
  expect((await snapshot(guest)).requests).toMatchObject([{ inviteId: link.id, requestId: link.id }]);
  expect((await change(ownerCookie, operation(id, { kind: 'approve', inviteId: link.id }))).status).toBe(200);
  expect(await invitePreview(guest, link.token)).toEqual({ status: 'member', groupId: id });
  expect(await invitePreview(visitor, link.token)).toMatchObject({ status: 'available' });
});

const findGroup = async (auth: Auth, id: string) => (await snapshot(auth)).groups.find(group => group.id === id)!;

function equalExpense(payer: string, participants = [payer], currency = 'EUR', total = 1000): ExpenseInput {
  return { description: 'Tickets', occurredAt: 1234, financial: {
    currency, total, payers: [{ memberId: payer, amount: total }],
    split: { method: 'equal', inputs: [...participants].sort().map(memberId => ({ memberId, amount: 0 })) },
  } };
}

async function joinGroup(id: string, auth: Auth, name: string) {
  const invite = await makeInvite(id);
  const member = { id: randomUUID(), name };
  expect((await change(auth, operation(id, { kind: 'join', inviteId: invite.id, selection: { newMember: member } }), invite.token))
    .status).toBe(200);
  return member;
}

test('ledger permissions, exact balances, partial settlement, edit, void, and deletion are shared across identities', async () => {
  const { id, member: ava } = await createGroup();
  const ben = await joinGroup(id, guest, 'Ben');
  const casey = await joinGroup(id, otherCookie, 'Casey');
  const invite = await makeInvite(id);
  const expense = operation(id, { kind: 'add-expense', expense: {
    description: ' Dinner ', occurredAt: 1200, financial: {
      currency: 'EUR', total: 12000, payers: [{ memberId: ava.id, amount: 9000 }, { memberId: ben.id, amount: 3000 }],
      split: { method: 'unequal', inputs: [{ memberId: ava.id, amount: 6000 },
        { memberId: ben.id, amount: 4000 }, { memberId: casey.id, amount: 2000 }] },
    },
  } });
  expect(await invitePreview(visitor, invite.token)).toEqual({ status: 'available', name: 'Trip', requireApproval: false, members: [] });
  expect((await change(visitor, expense)).status).toBe(403);
  expect((await snapshot(visitor)).groups).toEqual([]);
  expect((await change(otherCookie, expense)).status).toBe(200);
  expect((await change(guest, operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { description: 'Group dinner' } }))).status).toBe(200);
  expect((await findGroup(otherCookie, id)).ledger?.expenses[0]).toMatchObject({
    id: expense.id, description: 'Group dinner', occurredAt: 1200, createdBy: casey.id, updatedBy: ben.id,
  });
  const expected = async (values: bigint[]) => {
    const group = await findGroup(otherCookie, id);
    const nets = ledgerBalances(group.ledger).get('EUR')!;
    expect([nets.get(ava.id), nets.get(ben.id), nets.get(casey.id)]).toEqual(values);
    expect(balanceLabels(group.ledger, casey.id)).toEqual(['You owe EUR 20.00']);
  };
  await expected([3000n, -1000n, -2000n]);
  const input: PaymentInput = { currency: 'EUR', from: ben.id, to: ava.id, amount: 400, occurredAt: 1235 };
  const payment = operation(id, { kind: 'record-payment', payment: input, suggested: true });
  expect((await change(guest, payment)).status).toBe(200);
  await expected([2600n, -600n, -2000n]);
  expect((await change(otherCookie, operation(id, {
    kind: 'edit-payment', paymentId: payment.id, payment: { ...input, amount: 600 },
  }))).status).toBe(200);
  await expected([2400n, -400n, -2000n]);
  const voidPayment = operation(id, { kind: 'void-payment', paymentId: payment.id });
  expect((await change(guest, voidPayment)).status).toBe(200);
  expect((await change(guest, voidPayment)).status).toBe(200);
  expect((await change(guest, operation(id, { kind: 'void-payment', paymentId: payment.id }))).status).toBe(200);
  await expected([3000n, -1000n, -2000n]);
  const { activity, ledger } = await findGroup(guest, id);
  expect(ledger?.payments[0]).toMatchObject({ id: payment.id, amount: 600, voidedBy: ben.id });
  expect(activity.filter(entry => entry.changes.some(change => change.action === 'Voided settlement'))).toHaveLength(1);
  const edit = activity.find(entry => entry.changes.some(change => change.action === 'Edited payment'));
  expect(edit?.changes.map(change => change.action)).toEqual([
    'Edited payment', 'Changed payment fields', 'Previous payment · EUR 4.00', 'Paid by', 'Paid to',
    'Saved payment · EUR 6.00', 'Paid by', 'Paid to',
  ]);
  expect((await change(guest, operation(id, { kind: 'edit-payment', paymentId: payment.id, payment: input }))).status).toBe(409);
  for (const [from, amount] of [[ben.id, 1000], [casey.id, 2000]] as const) {
    const full = operation(id, { kind: 'record-payment', payment: { ...input, from, amount }, suggested: true });
    expect((await change(guest, full)).status).toBe(200);
  }
  const settled = await findGroup(guest, id);
  expect([...ledgerBalances(settled.ledger).get('EUR')!.values()]).toEqual([0n, 0n, 0n]);
  expect((await change(guest, operation(id, { kind: 'delete-expense', expenseId: expense.id }))).status).toBe(200);
  expect((await change(otherCookie, operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { description: 'Late edit' } }))).status).toBe(409);
  expect(await findGroup(guest, id)).toMatchObject({ defaultCurrency: 'EUR', ledger: { expenses: [] } });
  expect(balanceLabels((await findGroup(guest, id)).ledger, casey.id)).toEqual(['You’re owed EUR 20.00']);
});

test('first currency follows commit order and an explicit default takes precedence', async () => {
  const { id, member } = await createGroup();
  const guestMember = await joinGroup(id, guest, 'Guest');
  const initial = await findGroup(guest, id);
  expect(initial.defaultCurrency).toBeUndefined();
  expect(initial.ledger).toMatchObject({ expenses: [], payments: [] });
  const first = operation(id, { kind: 'add-expense', expense: equalExpense(member.id) });
  const second = operation(id, { kind: 'add-expense', expense: equalExpense(guestMember.id, undefined, 'USD') });
  const results = await Promise.all([change(ownerCookie, first), change(guest, second)]);
  expect(results.map(result => result.status)).toEqual([200, 200]);
  const group = await findGroup(guest, id);
  const initialization = group.activity.filter(entry => entry.changes.some(event => event.action === 'Set the first default expense currency'));
  expect(initialization).toHaveLength(1);
  expect(initialization[0].operation).toBe(group.ledger?.expenses[0].id);
  expect(group.defaultCurrency).toBe(group.ledger?.expenses[0].financial.currency);
  expect(group.activity.filter(entry => entry.changes.some(event => event.action === 'Added expense'))).toHaveLength(2);

  const other = await createGroup();
  const otherGuest = await joinGroup(other.id, visitor, 'Guest');
  expect((await change(visitor, operation(other.id, { kind: 'set-currency', currency: 'JPY' }))).status).toBe(200);
  expect((await change(visitor, operation(other.id, { kind: 'add-expense', expense: equalExpense(otherGuest.id, undefined, 'KWD', 1234) }))).status).toBe(200);
  expect(await findGroup(ownerCookie, other.id)).toMatchObject({ defaultCurrency: 'JPY', ledger: {
    expenses: [{ financial: { currency: 'KWD', total: 1234 }, owed: [{ memberId: otherGuest.id, amount: 1234 }] }],
  } });
  const changeDefault = operation(other.id, { kind: 'set-currency', currency: 'USD' });
  expect((await change(visitor, changeDefault)).status).toBe(200);
  expect((await change(visitor, changeDefault)).status).toBe(200);
  expect((await change(visitor, operation(other.id, { kind: 'set-currency', currency: 'USD' }))).status).toBe(200);
  const updated = await findGroup(ownerCookie, other.id);
  expect(updated.defaultCurrency).toBe('USD');
  expect(updated.activity.filter(entry => entry.changes.some(event => event.action === 'Changed the default expense currency')))
    .toHaveLength(2);
});

test('independent edits merge and a stale suggestion can be reviewed and recorded manually', async () => {
  const { id, member } = await createGroup();
  const friend = await joinGroup(id, guest, 'Guest');
  const input = equalExpense(member.id, [member.id, friend.id]);
  const expense = operation(id, { kind: 'add-expense', expense: input });
  await change(ownerCookie, expense);
  const financial = equalExpense(member.id, [member.id, friend.id], 'EUR', 200).financial;
  const responses = await Promise.all([
    change(ownerCookie, operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { description: ' Renamed ' } })),
    change(guest, operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { financial } })),
    change(ownerCookie, operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { occurredAt: 0 } })),
  ]);
  expect(responses.map(response => response.status)).toEqual([200, 200, 200]);
  expect((await findGroup(guest, id)).ledger?.expenses[0]).toMatchObject({ description: 'Renamed', financial, occurredAt: 0 });
  const payment = { from: friend.id, to: member.id, currency: 'EUR', amount: 500, occurredAt: 6000 };
  const rejected = operation(id, { kind: 'record-payment', payment, suggested: true });
  const response = await change(guest, rejected);
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: 'stale-suggestion' });
  expect((await findGroup(guest, id)).activity.some(entry => entry.operation === rejected.id)).toBe(false);
  expect((await change(guest, operation(id, { kind: 'record-payment', payment }))).status).toBe(200);
  expect(balanceLabels((await findGroup(guest, id)).ledger, friend.id)).toEqual(['You’re owed EUR 4.00']);
});

test('the write lock protects unsettled placeholders, departure keeps ID, and owner removal preserves former balances', async () => {
  const { id, member } = await createGroup();
  const friend = await joinGroup(id, guest, 'Guest');
  const placeholder = { id: randomUUID(), name: 'Placeholder' };
  await change(ownerCookie, operation(id, { kind: 'add-member', member: placeholder }));
  const removePlaceholder = operation(id, { kind: 'remove-member', memberId: placeholder.id });
  const eur = equalExpense(member.id, [placeholder.id], 'EUR');
  const usd = equalExpense(placeholder.id, [member.id], 'USD');
  await change(ownerCookie, operation(id, { kind: 'add-expense', expense: eur }));
  await change(ownerCookie, operation(id, { kind: 'add-expense', expense: usd }));
  expect((await change(ownerCookie, removePlaceholder)).status).toBe(409);
  const join = await makeInvite(id);
  expect((await change(visitor, operation(id, { kind: 'join', inviteId: join.id, selection: { memberId: placeholder.id } }), join.token)).status).toBe(200);
  const departure = operation(id, { kind: 'leave' });
  const expense = operation(id, { kind: 'add-expense', expense: equalExpense(friend.id, [member.id]) });
  expect((await change(visitor, departure)).status).toBe(200);
  expect((await change(guest, expense)).status).toBe(200);
  expect((await snapshot(visitor)).groups).toEqual([]);
  expect((await change(visitor, expense)).status).toBe(403);
  expect((await findGroup(guest, id)).members).toContainEqual(expect.objectContaining({
    ...placeholder, status: 'name-only', departed: true,
  }));
  const reclaim = await makeInvite(id);
  expect((await change(visitor, operation(id, { kind: 'join', inviteId: reclaim.id, selection: { memberId: placeholder.id } }),
    reclaim.token)).status).toBe(200);
  expect(balanceLabels((await findGroup(visitor, id)).ledger, placeholder.id))
    .toEqual(['You owe EUR 10.00', 'You’re owed USD 10.00']);
  expect((await change(ownerCookie, operation(id, { kind: 'remove-member', memberId: friend.id }))).status).toBe(200);
  expect((await change(guest, expense)).status).toBe(403);
  expect((await findGroup(visitor, id)).formerMembers).toContainEqual(friend);
  expect((await change(ownerCookie, operation(id, {
    kind: 'record-payment', payment: { from: member.id, to: friend.id, amount: 1000, currency: 'EUR', occurredAt: 0 },
  }))).status).toBe(200);
  expect(balanceLabels((await findGroup(visitor, id)).ledger, friend.id)).toEqual([]);
  for (const draft of [equalExpense(friend.id), equalExpense(member.id, [friend.id]), equalExpense(randomUUID(), [member.id])]) {
    expect((await change(ownerCookie, operation(id, { kind: 'add-expense', expense: draft }))).status).toBe(409);
  }
  expect((await change(visitor, departure)).status).toBe(200); // The original leave receipt remains idempotent.
  expect((await change(visitor, operation(id, { kind: 'leave' }))).status).toBe(200);
  for (const payment of [
    { from: placeholder.id, to: member.id, amount: 1000, currency: 'EUR', occurredAt: 0 },
    { from: member.id, to: placeholder.id, amount: 1000, currency: 'USD', occurredAt: 0 },
  ]) expect((await change(ownerCookie, operation(id, { kind: 'record-payment', payment }))).status).toBe(200);
  expect((await change(ownerCookie, removePlaceholder)).status).toBe(200);
  expect((await findGroup(ownerCookie, id)).formerMembers).toContainEqual(placeholder);
});

test('failed ledger activity rolls back the ledger, default and receipt together', async () => {
  const { id, member } = await createGroup();
  const expense = operation(id, { kind: 'add-expense', expense: equalExpense(member.id) });
  await db.exec('ALTER TABLE monoso.group_activity ADD CONSTRAINT test_fail_ledger_activity CHECK (event_order <> 2)');
  try {
    expect((await change(ownerCookie, expense)).status).toBe(503);
    expect(await findGroup(ownerCookie, id)).toMatchObject({ ledger: { expenses: [] } });
    expect((await findGroup(ownerCookie, id)).defaultCurrency).toBeUndefined();
    expect((await db.query('SELECT 1 FROM monoso.group_operations WHERE operation = $1', [expense.id])).rows).toEqual([]);
  } finally {
    await db.exec('ALTER TABLE monoso.group_activity DROP CONSTRAINT test_fail_ledger_activity');
  }
  expect((await change(ownerCookie, expense)).status).toBe(200);
  expect((await change(ownerCookie, expense)).status).toBe(200);
  expect((await findGroup(ownerCookie, id)).ledger?.expenses).toHaveLength(1);
  expect((await findGroup(ownerCookie, id)).activity.filter(entry => entry.operation === expense.id)).toHaveLength(1);
});

test.each([false, true])('account deletion after a name-only departure preserves net and redacts prior names (claimed=%s)', async claimed => {
  const { id, member } = await createGroup();
  const friend = await joinGroup(id, guest, 'Guest Owner');
  const expense = operation(id, { kind: 'add-expense', expense: equalExpense(friend.id, [member.id]) });
  expect((await change(ownerCookie, expense)).status).toBe(200);
  expect((await change(ownerCookie, operation(id, { kind: 'leave' }))).status).toBe(200);
  if (claimed) {
    const invite = await makeInvite(id, guest);
    const claim = operation(id, { kind: 'join', inviteId: invite.id, selection: { memberId: member.id } });
    expect((await change(visitor, claim, invite.token)).status).toBe(200);
    expect((await change(visitor, operation(id, { kind: 'rename-member', member: { id: member.id, name: 'New claimant' } }))).status)
      .toBe(200);
  }
  const previous = await findGroup(guest, id);
  const result = await post('delete', ownerCookie, { operation: randomUUID(), password: 'testing-only' });
  expect(await result.json()).toEqual({ status: 'deleted' });
  const surviving = await findGroup(guest, id);
  expect(surviving.history).not.toBe(previous.history);
  expect(surviving.activity.find(entry => entry.operation === expense.id)).toMatchObject({
    actor: { id: member.id, name: 'Deleted member' },
    changes: expect.arrayContaining([expect.objectContaining({ action: 'Owed share', person: { id: member.id, name: 'Deleted member' } })]),
  });
  expect(surviving.members.find(entry => entry.id === member.id)).toMatchObject({
    status: claimed ? 'active' : 'name-only', name: claimed ? 'New claimant' : 'Deleted member',
  });
  expect(balanceLabels(surviving.ledger, member.id)).toEqual(['You owe EUR 10.00']);
});

test('the API round-trips split inputs and rejects invalid amounts without recording an event', async () => {
  const { id, member } = await createGroup();
  const friend = await joinGroup(id, guest, 'Friend');
  const ids = [member.id, friend.id].sort();
  for (const [method, weights, allocations] of [
    ['equal', [0, 0], [601, 600]],
    ['unequal', [700, 501], [700, 501]],
    ['percentage', [7500, 2500], [901, 300]],
    ['shares', [3, 1], [901, 300]],
    ['adjustment', [400, 0], [801, 400]],
  ] as const) {
    const expense = equalExpense(member.id, ids, 'KWD', 1201);
    expense.financial.split = { method, inputs: ids.map((memberId, i) => ({ memberId, amount: weights[i] })) };
    const submission = operation(id, { kind: 'add-expense', expense });
    expect((await change(guest, submission)).status).toBe(200);
    expect((await findGroup(ownerCookie, id)).ledger?.expenses.find(entry => entry.id === submission.id)).toMatchObject({
      financial: expense.financial, owed: ids.map((memberId, i) => ({ memberId, amount: allocations[i] })),
    });
  }
  const expense = equalExpense(member.id);
  const invalid = [
    { ...expense.financial, total: 0 },
    { ...expense.financial, payers: [{ memberId: member.id, amount: 1001 }] },
    { ...expense.financial, currency: 'JPY', total: 1000.5 },
  ];
  for (const financial of invalid) {
    const submission = operation(id, { kind: 'add-expense', expense: { ...expense, financial } });
    expect((await change(guest, submission)).status).toBe(400);
    expect((await findGroup(ownerCookie, id)).activity.some(entry => entry.operation === submission.id)).toBe(false);
  }
});

test('a removed former payer can keep the existing role and a past edit can reopen their balance', async () => {
  const { id, member } = await createGroup();
  const friend = await joinGroup(id, guest, 'Friend');
  const expense = operation(id, { kind: 'add-expense', expense: equalExpense(friend.id, [member.id]) });
  await change(guest, expense);
  await change(ownerCookie, operation(id, { kind: 'remove-member', memberId: friend.id }));
  const payment = { from: member.id, to: friend.id, amount: 1000, currency: 'EUR', occurredAt: 0 };
  expect((await change(ownerCookie, operation(id, { kind: 'record-payment', payment }))).status).toBe(200);
  expect(balanceLabels((await findGroup(ownerCookie, id)).ledger, friend.id)).toEqual([]);
  const financial = equalExpense(friend.id, [member.id], 'EUR', 2000).financial;
  const edit = operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { financial } });
  expect((await change(ownerCookie, edit)).status).toBe(200);
  expect(balanceLabels((await findGroup(ownerCookie, id)).ledger, friend.id)).toEqual(['You’re owed EUR 10.00']);
  const newRole = equalExpense(friend.id, [member.id, friend.id], 'EUR', 2000).financial;
  expect((await change(ownerCookie, operation(id, { kind: 'edit-expense', expenseId: expense.id, patch: { financial: newRole } }))).status)
    .toBe(409);
});

test('account closure asks for confirmation when the last active member has an open group ledger', async () => {
  const { id, member } = await createGroup();
  const placeholder = { id: randomUUID(), name: 'Guest' };
  await change(ownerCookie, operation(id, { kind: 'add-member', member: placeholder }));
  await change(ownerCookie, operation(id, { kind: 'add-expense', expense: equalExpense(member.id, [placeholder.id]) }));
  const deletion = { operation: randomUUID(), password: 'testing-only' };
  expect(await (await post('delete', ownerCookie, deletion)).json())
    .toEqual({ status: 'group-closure-confirmation-required', openBalances: true });
  expect((await findGroup(ownerCookie, id)).ledger?.expenses).toHaveLength(1);
  expect(await (await post('delete', ownerCookie, { ...deletion, allowGroupClosure: true })).json()).toEqual({ status: 'deleted' });
  expect((await db.query('SELECT state FROM monoso.groups WHERE id = $1', [id])).rows).toEqual([{ state: null }]);
});

test('payers can save a proportional contribution method with a shared custom currency', async () => {
  const { id, member } = await createGroup();
  const friend = await joinGroup(id, guest, 'Friend');
  const expense = equalExpense(member.id, [member.id, friend.id], 'TRIP', 600);
  expense.financial.payers = [{ memberId: member.id, amount: 400 }, { memberId: friend.id, amount: 200 }];
  expense.financial.payerSplit = { method: 'shares', inputs: [
    { memberId: member.id, amount: 2 }, { memberId: friend.id, amount: 1 },
  ] };
  const submission = operation(id, { kind: 'add-expense', expense });
  expect((await change(guest, submission)).status).toBe(200);
  const reopened = await findGroup(ownerCookie, id);
  expect(reopened.defaultCurrency).toBe('TRIP');
  expect(reopened.ledger?.expenses[0].financial.payerSplit).toMatchObject({
    method: 'shares', inputs: expect.arrayContaining(expense.financial.payerSplit.inputs),
  });
  const tampered = operation(id, { kind: 'edit-expense', expenseId: submission.id, patch: { financial: {
    ...expense.financial, payers: [{ memberId: member.id, amount: 200 }, { memberId: friend.id, amount: 400 }],
  } } });
  expect((await change(guest, tampered)).status).toBe(400);
  expect((await findGroup(ownerCookie, id)).ledger?.expenses[0].financial.payers).toEqual(expect.arrayContaining(expense.financial.payers));
});
