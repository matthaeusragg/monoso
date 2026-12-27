import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { Pool, type PoolClient } from '@neondatabase/serverless';
import accountServer from '../server/account';
import { emptyDataset } from '../services/account/dataset';

const user = { id: '7290cca6-23af-440c-8e38-b422f21d4ba6', email: 'account@example.org', emailVerified: false };
const token = '__Secure-better-auth.session_token=opaque';
const env = { ...process.env };
const revision = '592c2811-c392-49ec-9a7a-f8d56c89fa49';
const noRows = { rows: [], rowCount: 0, fields: [] };

beforeEach(() => {
  process.env.NEON_AUTH_BASE_URL = 'https://auth.example.org/auth';
  process.env.MONOSO_EMAIL_ENABLED = 'true';
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...env };
});

function post(path: string, body: object = {}, credential?: string) {
  return accountServer.fetch(new Request(`https://accounts.example.org/${path}`, {
    method: 'POST',
    headers: credential ? { Authorization: `Bearer ${credential}` } : {},
    body: JSON.stringify(body),
  }));
}

function verifiedDatabase() {
  const query = jest.fn<(statement: string, parameters?: unknown[]) => Promise<{
    rows: object[]; rowCount: number; fields?: { name: string }[];
  }>>().mockResolvedValue(noRows)
    .mockResolvedValueOnce(noRows) // Begin
    .mockResolvedValueOnce(noRows) // Account lock
    .mockResolvedValueOnce(noRows); // Pending deletions
  const release = jest.fn();
  const client = { query, release } as unknown as PoolClient;
  jest.spyOn(Pool.prototype, 'connect').mockImplementation(async () => client);
  jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ user: { ...user, emailVerified: true } }));
  return { query, release };
}

test('requires a current provider session and a verified email for cloud reads, import and sync', async () => {
  const provider = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ user }));
  expect((await post('dataset')).status).toBe(401);
  expect((await post('sync')).status).toBe(401);
  expect(provider).not.toHaveBeenCalled();
  expect((await post('dataset', {}, token)).status).toBe(403);
  const dataset = {
    categories: [], transactions: [],
    settings: { startDate: '2000-01-01', periodLength: 'monthly', defaultCurrency: '€',
      analyseIncomeInstead: false, spreadIrregularTransactions: true },
  };
  expect((await post('import', { operation: user.id, source: user.id, dataset }, token)).status).toBe(403);
  expect((await post('sync', { revision: null, dataset }, token)).status).toBe(403);
  expect(provider).toHaveBeenLastCalledWith('https://auth.example.org/auth/get-session?disableCookieCache=true',
    expect.objectContaining({ headers: expect.objectContaining({ Cookie: token }) }));
});

test('rejects malformed or unconditional uploads before touching the database', async () => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ user: { ...user, emailVerified: true } }));
  expect((await post('sync', { revision: 'bad-revision' }, token)).status).toBe(400);
  expect((await post('sync', { dataset: { transactions: [] } }, token)).status).toBe(400);
  expect((await post('sync', { revision: null, dataset: { transactions: [] } }, token)).status).toBe(400);
});

test('a stale upload returns the current account snapshot without writing', async () => {
  const { query, release } = verifiedDatabase();
  const { settings, categories, transactions } = emptyDataset;
  query.mockResolvedValueOnce({ ...noRows, rows: [{ revision, settings }], rowCount: 1 })
    .mockResolvedValueOnce({ rows: [{ categories, transactions }], rowCount: 1 });

  const stale = await post('sync', { revision: null, dataset: emptyDataset, userId: 'another-account' }, token);
  expect(stale.status).toBe(200);
  expect(await stale.json()).toEqual({ status: 'snapshot', dataset: emptyDataset, revision });
  expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM monoso.datasets'), [user.id]);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('FROM monoso.transactions'), [user.id]);
  expect(query.mock.calls.map(([sql]) => sql)).not.toEqual(expect.arrayContaining([expect.stringMatching(/INSERT|UPDATE|DELETE/)]));
  expect(release).toHaveBeenCalledTimes(1);
});

test('uploads to a new account on the legacy schema before migration', async () => {
  const { query } = verifiedDatabase();
  query.mockResolvedValueOnce({ ...noRows, fields: [{ name: 'dataset' }] })
    .mockResolvedValueOnce({ rows: [{ dataset: emptyDataset, revision }], rowCount: 1 });

  const response = await post('sync', { revision: null, dataset: emptyDataset }, token);
  expect(await response.json()).toEqual({ status: 'saved', dataset: emptyDataset, revision });
  expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO monoso.datasets (user_id, dataset)'),
    [user.id, JSON.stringify(emptyDataset)]);
  expect(query).toHaveBeenLastCalledWith('COMMIT');
});

test('a failed record write rolls back the revision and the preceding record write', async () => {
  const { query, release } = verifiedDatabase();
  query.mockResolvedValueOnce(noRows)
    .mockResolvedValueOnce({ rows: [{ revision }], rowCount: 1 }) // Dataset metadata
    .mockResolvedValueOnce(noRows) // Categories
    .mockRejectedValueOnce(new Error('Transaction rows could not be saved'));
  jest.spyOn(console, 'error').mockImplementation(() => {});

  const response = await post('sync', { revision: null, dataset: emptyDataset }, token);
  expect(response.status).toBe(503);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO monoso.categories'),
    [user.id, JSON.stringify(emptyDataset.categories)]);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO monoso.transactions'), [user.id, '[]']);
  expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  expect(query).not.toHaveBeenCalledWith('COMMIT');
  expect(release).toHaveBeenCalledTimes(1);
});

test('suppresses account-existence differences from the reset provider', async () => {
  const provider = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    const { email } = JSON.parse(String(init?.body));
    return email === user.email ? Response.json({ success: true }) : Response.json({ code: 'USER_NOT_FOUND' }, { status: 400 });
  });
  const known = await post('request-reset', { email: user.email });
  const unknown = await post('request-reset', { email: 'missing@example.org' });
  expect(known.status).toBe(200);
  expect(unknown.status).toBe(known.status);
  expect(await unknown.json()).toEqual(await known.json());
  expect(provider).toHaveBeenCalledTimes(2);
});

test('rejects invalid recovery codes and disables outgoing mail before preview SMTP is configured', async () => {
  const provider = jest.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({ code: 'INVALID_OTP' }, { status: 400 }));
  const reset = await post('reset', { email: user.email, otp: '111111', password: 'a-new-password' });
  expect(reset.status).toBe(400);
  expect(await reset.json()).toMatchObject({ message: expect.stringContaining('code') });
  delete process.env.MONOSO_EMAIL_ENABLED;
  expect((await post('request-reset', { email: user.email })).status).toBe(503);
  expect(provider).toHaveBeenCalledTimes(1);
});
