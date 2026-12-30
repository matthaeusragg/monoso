import { createHash } from 'node:crypto';
import { Pool, type PoolClient } from '@neondatabase/serverless';
import type { AccountUser, DatasetSnapshot, DatasetSyncResult } from '../../services/account/api';
import { importDataset, type Dataset } from '../../services/account/dataset';
import { readDataset, saveDataset } from './storage';
import { GroupError, readOperation } from '../groups/domain';
import { applyOperation, guestIdentity, loadGroups, previewInvite, removeAccountGroups } from '../groups/storage';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const SESSION_COOKIE = /^(?:__Secure-)?(?:better-auth|neon-auth)\.session_token=[^\s;,]+$/;
const maxRequestSize = 8 * 1024 * 1024;

class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function auth(path: string, body?: object, cookie?: string) {
  const base = process.env.NEON_AUTH_BASE_URL;
  if (!base) throw new RequestError(503, 'Account service is temporarily unavailable.');
  return fetch(`${base.replace(/\/$/, '')}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: process.env.MONOSO_AUTH_ORIGIN ?? new URL(base).origin,
      'Content-Type': 'application/json',
      ...(cookie && { Cookie: cookie }),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  });
}

function userFrom(value: { user?: AccountUser } | null): AccountUser {
  const user = value?.user;
  if (!user || !UUID.test(user.id) || typeof user.email !== 'string') {
    throw new RequestError(401, 'Your session has ended. Sign in again.');
  }
  return { id: user.id, email: user.email, emailVerified: user.emailVerified === true };
}

async function session(cookie?: string) {
  if (!cookie) return userFrom(null);
  // Resolve the session with Neon on each request so revoked sessions stop working immediately.
  const response = await auth('get-session?disableCookieCache=true', undefined, cookie);
  if (!response.ok && response.status !== 401) throw new RequestError(503, 'Couldn’t check your session. Try again.');
  return userFrom(response.ok ? await response.json() : null);
}

function sessionCookie(response: Response) {
  const cookie = response.headers.getSetCookie().map(value => value.split(';')[0])
    .find(value => SESSION_COOKIE.test(value));
  if (!cookie) throw new RequestError(503, 'Couldn’t start a session. Try signing in again.');
  return cookie;
}

function readString(body: Record<string, unknown>, key: string, max: number) {
  const value = body[key];
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new RequestError(400, `Enter a valid ${key}.`);
  }
  return value;
}

async function checked(response: Response, message: string) {
  if (response.status === 429) throw new RequestError(429, 'Too many attempts. Wait a few minutes and try again.');
  if (response.status >= 500) throw new RequestError(503, 'The account service is temporarily unavailable. Try again.');
  if (!response.ok) throw new RequestError(400, message);
  return response;
}

function validDataset(value: unknown): value is Dataset {
  if (!value || typeof value !== 'object') return false;
  const { transactions, categories, settings } = value as Dataset;
  return Array.isArray(transactions) && transactions.every(item =>
    item && typeof item.id === 'string' && typeof item.name === 'string'
    && typeof item.amount === 'string' && typeof item.timestamp === 'string'
    && typeof item.handling_type === 'string' && (item.category_id === undefined || typeof item.category_id === 'string'))
    && Array.isArray(categories) && categories.every(item =>
      item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.color === 'string'
      && Array.isArray(item.keywords) && item.keywords.every((keyword: unknown) =>
        keyword !== null && typeof keyword === 'object' && 'id' in keyword && typeof keyword.id === 'string'
        && 'word' in keyword && typeof keyword.word === 'string'))
    && !!settings && typeof settings.startDate === 'string'
    && typeof settings.defaultCurrency === 'string' && typeof settings.analyseIncomeInstead === 'boolean'
    && typeof settings.spreadIrregularTransactions === 'boolean'
    && ['daily', 'weekly', 'bi-weekly', 'monthly', 'quarter-yearly', 'half-yearly', 'yearly'].includes(settings.periodLength);
}

async function withAccount<T>(id: string, action: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [id]);
    const result = await action(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

async function withDataset<T>(user: AccountUser, action: (
  db: PoolClient, current: DatasetSnapshot, save: (dataset: Dataset) => Promise<DatasetSnapshot>,
) => Promise<T>) {
  if (!user.emailVerified) throw new RequestError(403, 'Confirm your email to access account data.');
  return withAccount(user.id, async db => {
    // Serialize writes per account so concurrent retries cannot replace one another.
    const pending = await db.query('SELECT 1 FROM monoso.deletions WHERE user_id = $1', [user.id]);
    if (pending.rowCount) throw new RequestError(409, 'Account deletion is pending.');
    const { snapshot, legacy } = await readDataset(db, user.id);
    return action(db, snapshot, dataset => saveDataset(db, user.id, dataset, snapshot, legacy));
  });
}

function importGuest(user: AccountUser, dataset: Dataset, operation: string, source: string) {
  return withDataset(user, async (db, current, save) => {
    const inserted = await db.query(
      'INSERT INTO monoso.imports (user_id, operation) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING operation',
      [user.id, operation],
    );
    // A prior success may have lost its response. Return current data without replaying it.
    if (!inserted.rowCount) return current;
    const merged = importDataset(current.revision === null ? null : current.dataset, dataset, source);
    return save(merged);
  });
}

function syncDataset(user: AccountUser, body: Record<string, unknown>) {
  const { dataset, revision } = body;
  if (revision !== undefined && revision !== null && (typeof revision !== 'string' || !UUID.test(revision))) {
    throw new RequestError(400, 'Invalid dataset revision.');
  }
  if (dataset !== undefined && (revision === undefined || !validDataset(dataset))) {
    throw new RequestError(400, 'The account dataset is invalid.');
  }
  return withDataset<DatasetSyncResult>(user, async (_db, current, save) => {
    // A competing import or sync advanced the revision. Return its data for reconciliation.
    if (revision !== current.revision) return { status: 'snapshot', ...current };
    if (dataset === undefined) return { status: 'unchanged' };
    return { status: 'saved', ...await save(dataset) };
  });
}

async function deleteAccount(cookie: string, body: Record<string, unknown>) {
  const operation = readString(body, 'operation', 36);
  if (!UUID.test(operation)) throw new RequestError(400, 'Invalid deletion request.');
  const digest = createHash('sha256').update(cookie).digest('hex');
  const lookup = () => pool.query(
    'SELECT user_id, completed_at FROM monoso.deletions WHERE operation = $1 AND session_digest = $2',
    [operation, digest],
  );
  let entry = (await lookup()).rows[0];
  if (entry?.completed_at) return reply({ status: 'deleted' });
  const key = process.env.MONOSO_NEON_API_KEY;
  const project = process.env.MONOSO_NEON_PROJECT_ID;
  const branch = process.env.NEON_BRANCH_ID;
  if (!key || !project || !branch) {
    if (entry) return reply({ status: 'pending' });
    throw new RequestError(501, 'Account deletion is temporarily unavailable.');
  }

  if (!entry) {
    const user = await session(cookie);
    if (!body.password) return reply({ status: 'confirmation-required' });
    const password = readString(body, 'password', 128);
    const reauth = await checked(await auth('sign-in/email', { email: user.email, password, rememberMe: false }),
      'The password was incorrect. Try again.');
    const reauthCookie = sessionCookie(reauth);
    const reauthenticated = userFrom(await reauth.json());
    const signOut = await auth('sign-out', {}, reauthCookie);
    if (!signOut.ok || reauthenticated.id !== user.id) throw new RequestError(503, 'Couldn’t confirm your identity. Try again.');
    const closure = await withAccount(user.id, async db => {
      const confirmation = await removeAccountGroups(db, user.id, operation, body.allowGroupClosure === true);
      if (confirmation) return confirmation;
      // Block any new uploads and remove expense data atomically with queuing
      // the identity deletion. The job can be retried after an upstream timeout.
      await db.query('DELETE FROM monoso.imports WHERE user_id = $1', [user.id]);
      await db.query('DELETE FROM monoso.datasets WHERE user_id = $1', [user.id]);
      await db.query(
        'INSERT INTO monoso.deletions (operation, session_digest, user_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [operation, digest, user.id],
      );
      return null;
    });
    if (closure) return reply(closure);
    entry = (await lookup()).rows[0];
    if (!entry) throw new RequestError(409, 'Account deletion was already requested on another device.');
    if (entry.completed_at) return reply({ status: 'deleted' });
  }

  const url = `https://console.neon.tech/api/v2/projects/${encodeURIComponent(project)}/branches/${encodeURIComponent(branch)}/auth/users/${encodeURIComponent(entry.user_id)}`;
  try {
    await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${key}` },
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    // The operation may have succeeded before the connection closed.
  }
  const finalized = await pool.query(
    `UPDATE monoso.deletions SET user_id = NULL, completed_at = now()
      WHERE user_id = $1
      AND NOT EXISTS (SELECT 1 FROM neon_auth."user" WHERE id = monoso.deletions.user_id)
      RETURNING operation`,
    [entry.user_id],
  );
  return reply({ status: finalized.rowCount || (await lookup()).rows[0]?.completed_at ? 'deleted' : 'pending' });
}

async function handleGroups(path: string, body: Record<string, unknown>, cookie?: string) {
  const user = cookie ? await session(cookie) : null;
  const identity = user ? { key: `account:${user.id}`, verified: user.emailVerified } : guestIdentity(body.guest);
  return withAccount(user?.id ?? identity.key, async db => {
    if (user) {
      const { rows: [account] } = await db.query<{ available: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM neon_auth."user" WHERE id = $1)
           AND NOT EXISTS (SELECT 1 FROM monoso.deletions WHERE user_id = $1) AS available`, [user.id],
      );
      if (!account?.available) throw new RequestError(401, 'Your session has ended. Sign in again.');
    }
    switch (path) {
      case 'groups': return reply(await loadGroups(db, identity, body.history));
      case 'group-change': return reply(await applyOperation(db, identity, readOperation(body.operation), body.invite));
      case 'group-preview': return reply(await previewInvite(db, identity, body.invite));
      default: throw new RequestError(404, 'Group action not found.');
    }
  });
}

async function handle(request: Request) {
  if (request.method !== 'POST') return reply({ message: 'Method not allowed.' }, 405);
  const path = new URL(request.url).pathname.slice(1);
  const groupAction = path === 'groups' || path.startsWith('group-');
  const tooLarge = groupAction ? 'This group request is too large.'
    : path === 'sync' ? 'This account dataset exceeds the sync limit.' : 'This guest dataset exceeds the import limit.';
  if (Number(request.headers.get('content-length')) > maxRequestSize) {
    return reply({ message: tooLarge }, 413);
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw) > maxRequestSize) return reply({ message: tooLarge }, 413);
  const body: Record<string, unknown> = JSON.parse(raw);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, 'Invalid account request.');
  const authorization = request.headers.get('Authorization');
  const cookie = authorization?.match(/^Bearer (.+)$/)?.[1];
  if ((cookie && !SESSION_COOKIE.test(cookie)) || (groupAction && authorization && !cookie)) {
    throw new RequestError(401, 'Your session has ended. Sign in again.');
  }
  if (groupAction) return handleGroups(path, body, cookie);

  if (path === 'sign-up' || path === 'sign-in') {
    const email = readString(body, 'email', 254).trim().toLowerCase();
    const password = readString(body, 'password', 128);
    const create = path === 'sign-up';
    const response = await checked(await auth(`${path}/email`, {
      email, password, ...(create ? { name: email } : { rememberMe: true }),
    }), create ? 'Couldn’t create the account. Check your email and password, or try signing in.'
      : 'Couldn’t sign in. Check your email and password, or reset your password.');
    return reply({ user: userFrom(await response.json()), token: sessionCookie(response) });
  }

  const sendsEmail = ['request-reset', 'send-verification'].includes(path);
  if (sendsEmail && process.env.MONOSO_EMAIL_ENABLED !== 'true') {
    throw new RequestError(503, 'Email delivery is temporarily unavailable. Try again later.');
  }
  if (path === 'request-reset') {
    await auth('email-otp/request-password-reset', { email: readString(body, 'email', 254) });
    return reply({ ok: true });
  }
  if (path === 'reset') {
    await checked(await auth('email-otp/reset-password', {
      email: readString(body, 'email', 254), otp: readString(body, 'otp', 6), password: readString(body, 'password', 128),
    }), 'The reset code or password was rejected. Check the code or request a new one.');
    return reply({ ok: true });
  }
  if (path === 'sign-out') {
    if (cookie) await checked(await auth('sign-out', {}, cookie), 'Couldn’t sign out. Try again.');
    return reply({ ok: true });
  }
  if (path === 'delete' && cookie) return deleteAccount(cookie, body);

  const user = await session(cookie);
  switch (path) {
    case 'session':
      return reply(user);
    case 'send-verification':
      if (!user.emailVerified) {
        await checked(await auth('email-otp/send-verification-otp', { email: user.email, type: 'email-verification' }, cookie),
          'Couldn’t send a confirmation code. Try again.');
      }
      return reply({ ok: true });
    case 'verify':
      if (!user.emailVerified) {
        await checked(await auth('email-otp/verify-email', { email: user.email, otp: readString(body, 'otp', 6) }, cookie),
          'The confirmation code is invalid or expired. Request a new code.');
      }
      return reply(await session(cookie));
    case 'dataset':
      return reply(await withDataset(user, async (_db, current) => body.versioned === true ? current : current.dataset));
    case 'sync':
      return reply(await syncDataset(user, body));
    case 'import': {
      const operation = readString(body, 'operation', 36);
      const source = readString(body, 'source', 36);
      if (!UUID.test(operation) || !UUID.test(source) || !validDataset(body.dataset)) throw new RequestError(400, 'The guest dataset is invalid.');
      const current = await importGuest(user, body.dataset, operation, source);
      return reply(body.versioned === true ? current : current.dataset);
    }
    default:
      return reply({ message: 'Account action not found.' }, 404);
  }
}

export default {
  async fetch(request: Request) {
    try {
      return await handle(request);
    } catch (error) {
      if (error instanceof GroupError) return reply({ message: error.message, code: error.code }, error.status);
      if (error instanceof RequestError) return reply({ message: error.message }, error.status);
      if (error instanceof SyntaxError) return reply({ message: 'Invalid account request.' }, 400);
      return reply({ message: 'The account service is temporarily unavailable. Try again.' }, 503);
    }
  },
};
