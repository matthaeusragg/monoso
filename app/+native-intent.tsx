import { randomUUID } from 'expo-crypto';
import { groupScheme, groupSecrets } from '@/services/groups/credentials';
import { readInviteLink } from '@/services/groups/links';

export async function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (!/^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?group-invite(?:[?#]|$)/i.test(path)) return path;
  try {
    const token = readInviteLink(path, groupScheme);
    const id = randomUUID();
    // Router parameters may appear in diagnostic breadcrumbs. Hand off a
    // secure-storage reference so the invitation itself never becomes one.
    await groupSecrets.write('incoming', id, token);
    return `/group-invite?incoming=${id}`;
  } catch {
    return '/group-invite?invalid=1';
  }
}
