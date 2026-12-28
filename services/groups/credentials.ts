import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { getRandomBytesAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { groupInviteScheme } from './links';

const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const guestKey = 'monoso.groups.guest.v1';
// Existing development clients can still load Metro before a native rebuild.
const application = requireOptionalNativeModule<Pick<typeof import('expo-application'), 'applicationId'>>('ExpoApplication');
export const groupScheme = groupInviteScheme(application?.applicationId ?? null, Constants.expoConfig?.scheme);

export type GuestCredential = { id: string; secret: string };
let guest: Promise<GuestCredential> | undefined;
export function deviceGuest() {
  guest ??= (async () => {
    const saved = await SecureStore.getItemAsync(guestKey);
    if (saved) return JSON.parse(saved) as GuestCredential;
    const secret = Array.from(await getRandomBytesAsync(32), byte => byte.toString(16).padStart(2, '0')).join('');
    const credential = { id: randomUUID(), secret };
    await SecureStore.setItemAsync(guestKey, JSON.stringify(credential), options);
    return credential;
  })().catch(error => {
    guest = undefined;
    throw error;
  });
  return guest;
}

export const groupSecrets = {
  read: (scope: string, id: string) => SecureStore.getItemAsync(`monoso.groups.${scope}.${id}`),
  write: (scope: string, id: string, token: string) => SecureStore.setItemAsync(`monoso.groups.${scope}.${id}`, token, options),
  remove: (scope: string, id: string) => SecureStore.deleteItemAsync(`monoso.groups.${scope}.${id}`),
};
