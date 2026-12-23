import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type SavedSession = { token: string; accountId: string; activationId: string; deletion?: string; closing?: boolean };
const sessionKey = 'monoso.account.session.v1';
export const nativeAccounts = Platform.OS === 'ios' || Platform.OS === 'android';

export async function readSession(): Promise<SavedSession | null> {
  if (!nativeAccounts) return null;
  const value = await SecureStore.getItemAsync(sessionKey);
  return value ? JSON.parse(value) : null;
}

export function saveSession(session: SavedSession) {
  return SecureStore.setItemAsync(sessionKey, JSON.stringify(session), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export function clearSession() {
  return SecureStore.deleteItemAsync(sessionKey);
}
