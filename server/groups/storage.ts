import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from '@neondatabase/serverless';
import { hasOpenBalances, isLedgerEdit } from '../../services/groups/ledger';
import { groupIdPattern, inviteTokenPattern, type Activity, type GroupOperation, type GroupSnapshot, type HistoryCursor } from '../../services/groups/model';
import { forgetIdentity, GroupError, groupView, membership, mutate, preview, readGroup, requestView, type GroupState, type Identity, type SavedGroupState } from './domain';

export function guestIdentity(credential: unknown): Identity {
  if (typeof credential !== 'string' || !/^[0-9a-f]{64}$/.test(credential)) {
    throw new GroupError(401, 'Your device could not identify its guest groups.');
  }
  return { key: 'guest:' + createHash('sha256').update(credential).digest('hex'), verified: false };
}

const inviteUnavailable = () => new GroupError(409, 'This invitation is no longer available.', 'invite-unavailable');

function signature(groupId: string, inviteId: string) {
  const key = process.env.MONOSO_GROUP_INVITE_KEY;
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) throw new GroupError(503, 'Group invitations are temporarily unavailable.');
  return createHmac('sha256', Buffer.from(key, 'hex')).update(`monoso.group-invite.v1:${groupId}:${inviteId}`).digest('base64url');
}

export function inviteReference(token: unknown) {
  const match = typeof token === 'string' && inviteTokenPattern.exec(token);
  if (!match) throw inviteUnavailable();
  const [, groupId, inviteId, proof] = match;
  if (!groupIdPattern.test(groupId) || !groupIdPattern.test(inviteId)
    || !timingSafeEqual(Buffer.from(proof), Buffer.from(signature(groupId, inviteId)))) throw inviteUnavailable();
  return { groupId, inviteId };
}

type GroupRow = { id: string; state: SavedGroupState | null };
type LiveGroupRow = { id: string; state: GroupState };
type ActivityPerson = Activity['actor'] & { attribution?: string };
type StoredActivity = Omit<Activity, 'actor' | 'changes'> & {
  actor: ActivityPerson;
  changes: (Omit<Activity['changes'][number], 'person'> & { person?: ActivityPerson })[];
};

async function lockGroup(db: PoolClient, id: string) {
  // Lock the ID even before the row exists. Account deletion takes these
  // same locks in ID order, after acquiring its account lock.
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('group:' || $1, 0))", [id]);
  const { rows } = await db.query<GroupRow>('SELECT id, state FROM monoso.groups WHERE id = $1', [id]);
  return rows[0];
}

export async function loadGroups(db: PoolClient, identity: Identity, rawCursors: unknown) {
  const cursors: Record<string, HistoryCursor> = {};
  if (rawCursors && typeof rawCursors === 'object' && !Array.isArray(rawCursors)) {
    for (const [id, value] of Object.entries(rawCursors)) {
      if (groupIdPattern.test(id) && typeof value?.history === 'string' && groupIdPattern.test(value.history)
        && Number.isInteger(value?.order) && value.order >= 0 && value.order <= 2147483647) {
        cursors[id] = { history: value.history, order: value.order };
      }
    }
  }
  // One statement gives the roster, permission check and activity a common
  // database snapshot. An anonymized history is sent again from the start.
  const { rows } = await db.query<{ state: SavedGroupState; history: string; activity: StoredActivity[] }>(
    `SELECT g.id, g.state, g.history, CASE
         WHEN (g.state->'members') @> $1::jsonb THEN COALESCE((
           SELECT jsonb_agg(a.entry ORDER BY a.event_order DESC)
           FROM monoso.group_activity a
           WHERE a.group_id = g.id AND a.event_order > CASE
             WHEN g.history::text = ($3::jsonb -> g.id::text ->> 'history')
             THEN ($3::jsonb -> g.id::text ->> 'order')::integer ELSE 0 END
         ), '[]'::jsonb) ELSE '[]'::jsonb END AS activity
       FROM monoso.groups g
       WHERE (g.state->'members') @> $1::jsonb OR (g.state->'invites') @> $2::jsonb OR (g.state->'invites') @> $4::jsonb
       ORDER BY g.id`,
    [JSON.stringify([{ identity: identity.key, status: 'active' }]),
      JSON.stringify([{ uses: [{ recipient: identity.key, status: 'awaiting-approval' }] }]),
      JSON.stringify(cursors), JSON.stringify([{ recipient: identity.key, status: 'awaiting-approval' }])],
  );
  const normalized = rows.map(row => ({ ...row, state: readGroup(row.state) }));
  const accounts = new Set(normalized.flatMap(({ state }) => membership(state, identity.key)
    ? state.members.flatMap(member => member.status === 'active' && member.identity?.startsWith('account:')
      ? [member.identity.slice('account:'.length)] : []) : []));
  // Sign-in uses email. The account username shown to members omits its domain.
  const usernames = new Map<string, string>();
  if (accounts.size > 0) {
    const { rows: names } = await db.query<{ id: string; username: string }>(
      `SELECT id, split_part(email, '@', 1) AS username FROM neon_auth."user" WHERE id = ANY($1::uuid[])`,
      [[...accounts]],
    );
    for (const { id, username } of names) if (username) usernames.set(`account:${id}`, username);
  }
  const groups: GroupSnapshot['groups'] = [];
  const requests: GroupSnapshot['requests'] = [];
  const now = Date.now();
  for (const { state, history, activity } of normalized) {
    const member = membership(state, identity.key);
    if (member) groups.push({ ...groupView(state, member, now, usernames), history, activity: activity.map(entry => ({
      ...entry, actor: publicPerson(entry.actor),
      changes: entry.changes.map(change => ({ ...change, person: change.person && publicPerson(change.person) })),
    })) });
    const request = requestView(state, identity.key);
    if (request) requests.push(request);
  }
  const shareTokens: Record<string, string> = {};
  if (process.env.MONOSO_GROUP_INVITE_KEY && /^[0-9a-f]{64}$/i.test(process.env.MONOSO_GROUP_INVITE_KEY)) {
    for (const group of groups) {
      for (const invite of group.invites) {
        if (invite.status === 'available') {
          shareTokens[`${group.id}.${invite.id}`] = `${group.id}.${invite.id}.${signature(group.id, invite.id)}`;
        }
      }
    }
  }
  return { groups, requests, shareTokens };
}

function publicPerson({ id, name }: ActivityPerson) {
  return { id, name };
}

export async function previewInvite(db: PoolClient, identity: Identity, token: unknown) {
  const { groupId, inviteId } = inviteReference(token);
  const { rows } = await db.query<GroupRow>('SELECT id, state FROM monoso.groups WHERE id = $1', [groupId]);
  const state = rows[0]?.state;
  return preview(state ? readGroup(state) : null, inviteId, identity.key, Date.now());
}

async function databaseTime(db: PoolClient) {
  const { rows: [row] } = await db.query<{ now: Date }>('SELECT clock_timestamp() AS now');
  return new Date(row.now).getTime();
}

async function saveMutation(db: PoolClient, row: GroupRow | undefined, groupId: string, operation: string,
  mutation: NonNullable<ReturnType<typeof mutate>>, now: number, redact?: Set<string>) {
  if (!mutation.state) {
    // All activity retires with the group. The closure timestamp and
    // action receipts support retries without keeping any group content.
    await db.query('DELETE FROM monoso.group_activity WHERE group_id = $1', [groupId]);
    await db.query('UPDATE monoso.groups SET state = NULL, closed_at = $2, closed_by_operation = $3, last_order = 0 WHERE id = $1',
      [groupId, new Date(now).toISOString(), operation]);
    return;
  }
  const state = JSON.stringify(mutation.state);
  const { rows: [{ last_order: order }] } = row
    ? await db.query<{ last_order: number }>(
      `UPDATE monoso.groups SET state = $2, last_order = last_order + $3,
       history = CASE WHEN $4 THEN gen_random_uuid() ELSE history END
       WHERE id = $1 RETURNING last_order`, [groupId, state, Number(mutation.changes.length > 0), !!redact?.size])
    : await db.query<{ last_order: number }>(
      'INSERT INTO monoso.groups (id, state, last_order) VALUES ($1, $2, 1) RETURNING last_order', [groupId, state]);

  if (mutation.changes.length) {
    const roster = mutation.state.members;
    // A name-only member can be claimed again under the same ledger ID.
    // Tag historical names so deletion can redact one identity's references.
    function attributed(person: ActivityPerson): ActivityPerson {
      return { ...person, attribution: roster.find(member => member.id === person.id)?.attribution };
    }
    const entry: StoredActivity = { operation, order, savedAt: now, actor: attributed(mutation.actor),
      changes: mutation.changes.map(change => ({ ...change, person: change.person && attributed(change.person) })) };
    await db.query('INSERT INTO monoso.group_activity (group_id, event_order, entry) VALUES ($1, $2, $3)',
      [groupId, order, JSON.stringify(entry)]);
  }
  if (redact?.size) {
    await db.query(
      `UPDATE monoso.group_activity SET entry = jsonb_set(
         CASE WHEN (entry->'actor'->>'id' || ':' || COALESCE(entry->'actor'->>'attribution', '')) = ANY($2::text[])
           THEN jsonb_set(entry, '{actor,name}', '"Deleted member"') ELSE entry END,
         '{changes}', (SELECT jsonb_agg(
           CASE WHEN (change->'person'->>'id' || ':' || COALESCE(change->'person'->>'attribution', '')) = ANY($2::text[])
             THEN jsonb_set(change, '{person,name}', '"Deleted member"') ELSE change END ORDER BY position
         ) FROM jsonb_array_elements(entry->'changes') WITH ORDINALITY AS c(change, position))
       )
       WHERE group_id = $1 AND ((entry->'actor'->>'id' || ':' || COALESCE(entry->'actor'->>'attribution', '')) = ANY($2::text[]) OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(entry->'changes') AS c(change)
         WHERE (change->'person'->>'id' || ':' || COALESCE(change->'person'->>'attribution', '')) = ANY($2::text[])
       ))`, [groupId, [...redact]],
    );
  }
}

export async function applyOperation(db: PoolClient, identity: Identity, op: GroupOperation, token: unknown) {
  if (op.kind === 'join') {
    const ref = inviteReference(token);
    if (ref.groupId !== op.groupId || ref.inviteId !== op.inviteId) throw inviteUnavailable();
  }
  const row = await lockGroup(db, op.groupId);
  const state = row?.state ? readGroup(row.state) : null;
  if (isLedgerEdit(op) && (!state || !membership(state, identity.key))) {
    throw new GroupError(403, 'You no longer have access to this group.', 'access-ended');
  }
  if (row) {
    const receipt = await db.query(
      'SELECT 1 FROM monoso.group_operations WHERE group_id = $1 AND identity = $2 AND operation = $3',
      [op.groupId, identity.key, op.id],
    );
    if (receipt.rowCount) return { status: 'committed' as const };
    if (op.kind === 'create') throw new GroupError(409, 'This group already exists.');
  }
  if (op.kind === 'issue' || op.kind === 'replace') signature(op.groupId, op.id);
  const now = await databaseTime(db);
  const mutation = mutate(state, identity, op, now);
  if (mutation) await saveMutation(db, row, op.groupId, op.id, mutation, now);
  await db.query('INSERT INTO monoso.group_operations (group_id, identity, operation) VALUES ($1, $2, $3)',
    [op.groupId, identity.key, op.id]);
  return { status: 'committed' as const };
}

export async function removeAccountGroups(db: PoolClient, userId: string, operation: string, allowClosure: boolean) {
  // Allows the new Function to serve older clients during an additive rollout.
  const { rows: [schema] } = await db.query<{ installed: boolean }>(
    "SELECT to_regclass('monoso.groups') IS NOT NULL AS installed",
  );
  if (!schema?.installed) return null;
  const key = `account:${userId}`;
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM monoso.groups
     WHERE (state->'members') @> $1::jsonb OR (state->'invites') @> $2::jsonb OR (state->'invites') @> $3::jsonb
       OR (state->'members') @> $4::jsonb
     ORDER BY id`,
    [JSON.stringify([{ identity: key }]), JSON.stringify([{ uses: [{ recipient: key }] }]),
      JSON.stringify([{ recipient: key }]), JSON.stringify([{ priorIdentities: [{ identity: key }] }])],
  );
  const locked: LiveGroupRow[] = [];
  for (const { id } of rows) {
    const row = await lockGroup(db, id);
    if (row?.state) locked.push({ id, state: readGroup(row.state) });
  }
  if (!allowClosure) {
    const closing = locked.filter(({ state }) => membership(state, key)
      && state.members.filter(member => member.status === 'active').length === 1);
    if (closing.length) {
      const openBalances = closing.some(({ state }) => hasOpenBalances(state.ledger));
      return { status: 'group-closure-confirmation-required' as const, ...(openBalances && { openBalances }) };
    }
  }

  for (const row of locked) {
    const now = await databaseTime(db);
    const mutation = forgetIdentity(row.state, key);
    await saveMutation(db, row, row.id, operation, mutation, now, mutation.attributions);
  }
  await db.query('DELETE FROM monoso.group_operations WHERE identity = $1', [key]);
  return null;
}
