import { expect, jest, test } from '@jest/globals';
import { createAccountApi, recoveryMessage, validateCode, validatePassword } from '@/services/account/api';
import { emptyDataset } from '@/services/account/dataset';

const user = { id: 'alice', email: 'alice@example.org', emailVerified: false };
const token = 'mock-session';
const endpoint = 'https://accounts.example.org';

test('normalizes login input and restores a session with the stored credential', async () => {
  const request = jest.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ user, token }))
    .mockResolvedValueOnce(Response.json(user));
  const api = createAccountApi(endpoint, request);
  const credentials = await api.authenticate('sign-in', ' Alice@Example.org ', 'example-password');
  expect(credentials).toEqual({ user, token });
  expect(request.mock.calls[0][0]).toBe(`${endpoint}/sign-in`);
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({
    email: user.email,
    password: 'example-password',
  });
  await expect(api.session(credentials.token)).resolves.toEqual(user);
  expect(request.mock.calls[1][1]?.headers).toMatchObject({ Authorization: `Bearer ${token}` });
});

test('both known and unknown addresses show the same reset confirmation', async () => {
  const request = jest.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  const api = createAccountApi(endpoint, request);
  await expect(api.requestReset(user.email)).resolves.toBe(recoveryMessage);
  await expect(api.requestReset('unknown@example.org')).resolves.toBe(recoveryMessage);
});

test('invalid inputs never reach the provider and an expired reset code is actionable', async () => {
  const request = jest.fn<typeof fetch>().mockResolvedValue(Response.json({
    message: 'Reset code expired. Request a new code.',
  }, { status: 400 }));
  const api = createAccountApi(endpoint, request);
  expect(() => api.authenticate('sign-in', 'bad-email', 'password')).toThrow('Enter a valid email address.');
  expect(() => validateCode('bad')).toThrow('six-digit');
  expect(() => validatePassword('short', true)).toThrow('8 to 128');
  expect(request).not.toHaveBeenCalled();
  await expect(api.reset(user.email, '123456', 'new-password')).rejects.toMatchObject({
    status: 400,
    message: 'Reset code expired. Request a new code.',
  });
});

test('network failures and sign-out use recoverable client behavior', async () => {
  const request = jest.fn<typeof fetch>()
    .mockRejectedValueOnce(new TypeError('network failure'))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  const api = createAccountApi(endpoint, request);
  await expect(api.signOut(token)).rejects.toThrow('Check your connection');
  await expect(api.signOut(token)).resolves.toEqual({ ok: true });
  expect(request.mock.calls[1][0]).toBe(`${endpoint}/sign-out`);
});

test('sends a revision for a conditional refresh or upload and retains the authenticated snapshot for reconciliation', async () => {
  const snapshot = { status: 'snapshot', revision: 'cloud-revision', dataset: emptyDataset };
  const request = jest.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ status: 'unchanged' }))
    .mockResolvedValueOnce(Response.json(snapshot));
  const api = createAccountApi(endpoint, request);
  await expect(api.sync(token, 'cached-revision')).resolves.toEqual({ status: 'unchanged' });
  await expect(api.sync(token, 'cached-revision', emptyDataset)).resolves.toEqual(snapshot);
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ revision: 'cached-revision' });
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ revision: 'cached-revision', dataset: emptyDataset });
  expect(request.mock.calls[1][1]?.headers).toMatchObject({ Authorization: `Bearer ${token}` });
  expect(request.mock.calls[1][0]).toBe(`${endpoint}/sync`);
});

test('sign-in and guest import accept account data from a Function without continuous sync', async () => {
  const credentials = { user: { ...user, emailVerified: true }, token };
  const request = jest.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(credentials))
    .mockResolvedValueOnce(Response.json(emptyDataset))
    .mockResolvedValueOnce(Response.json(emptyDataset))
    .mockResolvedValueOnce(Response.json({ message: 'Account action not found.' }, { status: 404 }));
  const api = createAccountApi(endpoint, request);

  await expect(api.authenticate('sign-in', user.email, 'example-password')).resolves.toEqual(credentials);
  await expect(api.load(token)).resolves.toEqual({ dataset: emptyDataset });
  await expect(api.importGuest(token, 'operation', 'source', emptyDataset)).resolves.toEqual({ dataset: emptyDataset });
  await expect(api.sync(token)).rejects.toMatchObject({ status: 404 });
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    `${endpoint}/sign-in`, `${endpoint}/dataset`, `${endpoint}/import`, `${endpoint}/sync`,
  ]);
});

test('requests revision metadata and handles upgrades without mistaking an unconfirmed import for data', async () => {
  const snapshot = { dataset: emptyDataset, revision: null };
  const request = jest.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  const api = createAccountApi(endpoint, request);

  await expect(api.load(token)).resolves.toEqual(snapshot);
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ versioned: true });
  await expect(api.importGuest(token, 'operation', 'source', emptyDataset)).rejects.toThrow('Couldn’t confirm your account data.');
});
