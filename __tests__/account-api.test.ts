import { expect, jest, test } from '@jest/globals';
import { createAccountApi, recoveryMessage, validateCode, validatePassword } from '@/services/account/api';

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
