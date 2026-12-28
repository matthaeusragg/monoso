import { groupIdPattern, inviteTokenPattern } from './model';

export function groupInviteScheme(applicationId: string | null, manifestScheme?: string | string[]) {
  // Metro can provide a manifest from a different variant than the installed app.
  if (applicationId === 'com.matthaeusragg.monoso.dev') return 'monoso-dev';
  if (applicationId === 'com.matthaeusragg.monoso') return 'monoso';
  const schemes = Array.isArray(manifestScheme) ? manifestScheme : [manifestScheme];
  return schemes.includes('monoso-dev') ? 'monoso-dev' : 'monoso';
}

export function inviteReference(token: string) {
  const match = inviteTokenPattern.exec(token);
  if (!match || !groupIdPattern.test(match[1]) || !groupIdPattern.test(match[2])) return null;
  return { groupId: match[1], inviteId: match[2] };
}

export function inviteLink(scheme: string, token: string) {
  return `${scheme}://group-invite?invite=${token}`;
}

export function readInviteLink(input: string, scheme: string) {
  const link = /^([a-z-]+):\/\/\/?group-invite\?invite=([^&#]+)$/.exec(input.trim());
  if (!link || link[1] !== scheme || !inviteReference(link[2])) {
    throw new Error('Enter a group invitation link for this version of monoso.');
  }
  return link[2];
}
