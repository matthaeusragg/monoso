import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import accountServer from '../server/account';

const user = { id: '7290cca6-23af-440c-8e38-b422f21d4ba6', email: 'account@example.org', emailVerified: false };
const token = '__Secure-better-auth.session_token=opaque';
const env = { ...process.env };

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

test('requires a current provider session and a verified email for cloud reads and import', async () => {
  const provider = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ user }));
  expect((await post('dataset')).status).toBe(401);
  expect(provider).not.toHaveBeenCalled();
  expect((await post('dataset', {}, token)).status).toBe(403);
  const dataset = {
    categories: [], transactions: [],
    settings: { startDate: '2000-01-01', periodLength: 'monthly', defaultCurrency: '€',
      analyseIncomeInstead: false, spreadIrregularTransactions: true },
  };
  expect((await post('import', { operation: user.id, source: user.id, dataset }, token)).status).toBe(403);
  expect(provider).toHaveBeenLastCalledWith('https://auth.example.org/auth/get-session?disableCookieCache=true',
    expect.objectContaining({ headers: expect.objectContaining({ Cookie: token }) }));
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
