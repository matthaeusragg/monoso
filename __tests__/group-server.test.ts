/** @jest-environment ./__tests__/support/postgres-environment.cjs */

import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, test } from '@jest/globals';
import type { PGlite } from '@electric-sql/pglite';
import { Pool, type PoolClient } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import accountServer from '../server/account';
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
