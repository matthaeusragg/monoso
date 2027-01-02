import { beforeEach, expect, jest, test } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';
import { clearSession, readSession, saveSession } from '@/services/account/secure-session';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
  setItemAsync: jest.fn(),
  getItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

beforeEach(() => { jest.clearAllMocks(); });

test('restores credentials and an interrupted deletion from device-only secure storage', async () => {
  const saved = { accountId: 'alice', activationId: 'confirmed-activation', token: 'opaque-provider-cookie', deletion: 'pending-deletion' };
  const write = jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
  const read = jest.mocked(SecureStore.getItemAsync);
  await saveSession(saved);
  const [key, value] = write.mock.calls[0];
  expect(write).toHaveBeenCalledWith(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  read.mockResolvedValueOnce(value);
  await expect(readSession()).resolves.toEqual(saved);
  await clearSession();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(key);
  read.mockResolvedValueOnce(null);
  await expect(readSession()).resolves.toBeNull();
});
