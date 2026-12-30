import { AccountApiError, type createAccountApi } from '../account/api';
import { draftInput, historyCursors, reconcileGroups, type GroupFeedback, type SavedInvite } from './cache';
import { groupSecrets } from './credentials';
import { isLedgerEdit } from './ledger';
import type { groupStore } from './local-store';
import type { Preview } from './model';

type GroupApi = Pick<ReturnType<typeof createAccountApi>, 'groups' | 'groupChange' | 'groupPreview'>;

function retryable(error: unknown) {
  return !(error instanceof AccountApiError) || error.status >= 500 || [401, 404, 429].includes(error.status);
}

export async function exchangeGroups(store: ReturnType<typeof groupStore>, api: GroupApi,
  auth: { token?: string; guest?: string }, stopped: () => boolean) {
  const started = Date.now();
  await store.update(cache => ({ ...cache, lastAttemptAt: started }));
  const initial = store.get();
  if (!initial || stopped()) return;
  const acknowledged = new Set<string>();
  const feedback: GroupFeedback[] = [];
  const lostAccess = new Set<string>();

  for (const operation of initial.queue) {
    if (stopped()) return;
    if (lostAccess.has(operation.groupId) && isLedgerEdit(operation)) continue;
    const saved = operation.kind === 'join' ? initial.links.find(link =>
      link.inviteId === operation.inviteId && link.groupId === operation.groupId) : undefined;
    const { expenseDraft, ...submitted } = operation;
    try {
      let token: string | undefined;
      if (operation.kind === 'join') {
        token = saved ? await groupSecrets.read(store.scope, saved.id) ?? undefined : undefined;
        if (!token) throw new AccountApiError(409, 'This invitation is no longer saved on this device. Open it again.');
      }
      const result = await api.groupChange(auth, submitted, token);
      if (result.status !== 'committed') throw new Error('Couldn’t confirm the group change.');
    } catch (error) {
      if (retryable(error)) throw error;
      if (stopped()) return;
      const code = error instanceof AccountApiError ? error.code : undefined;
      const ledgerDraft = isLedgerEdit(submitted) ? { ...submitted, expenseDraft } : undefined;
      const item = { id: operation.id, message: (error as Error).message, draft: draftInput(operation), linkId: saved?.id, code };
      if (code === 'access-ended') {
        lostAccess.add(operation.groupId);
        const prefix = `${operation.groupId}.`;
        const invalidShares = store.get()?.shareKeys.filter(id => id.startsWith(prefix)) ?? [];
        await store.update(cache => ({
          ...cache, groups: cache.groups.filter(group => group.id !== operation.groupId),
          queue: cache.queue.filter(entry => entry.id !== operation.id && !(entry.groupId === operation.groupId && isLedgerEdit(entry))),
          feedback: [...cache.feedback.filter(entry => entry.ledgerDraft?.groupId !== operation.groupId), item],
          shareKeys: cache.shareKeys.filter(id => !id.startsWith(prefix)),
        }));
        await Promise.all(invalidShares.map(id => groupSecrets.remove(store.scope, id).catch(() => {})));
      } else if (ledgerDraft) {
        // Roll back a definitively rejected overlay while retaining its
        // input, even if a later request or snapshot is temporarily unavailable.
        await store.update(cache => ({ ...cache, queue: cache.queue.filter(entry => entry.id !== operation.id),
          feedback: [...cache.feedback, { ...item, ledgerDraft }] }));
      } else {
        feedback.push(item);
      }
    }
    acknowledged.add(operation.id);
  }

  if (stopped()) return;
  const { shareTokens, ...snapshot } = await api.groups(auth, historyCursors(store.get() ?? initial));
  if (!Array.isArray(snapshot.groups) || !Array.isArray(snapshot.requests) || !shareTokens) {
    throw new Error('Couldn’t confirm the group data.');
  }
  const previews = new Map<string, Preview>();
  let previewIssue: unknown;
  for (const link of initial.links) {
    if (stopped()) return;
    // Edits can reopen expired or full links. A known membership is resolved
    // against the current roster, including removals and closures.
    const request = snapshot.requests.find(request => request.inviteId === link.inviteId && request.groupId === link.groupId);
    if (request) {
      previews.set(link.id, { status: 'awaiting-approval', request });
      continue;
    }
    if (link.preview?.status === 'member' && !snapshot.groups.some(group => group.id === link.groupId)) {
      previews.set(link.id, { status: 'removed' });
      continue;
    }
    if (link.preview && !['available', 'awaiting-approval', 'full', 'expired', 'accepted'].includes(link.preview.status)) continue;
    try {
      const token = await groupSecrets.read(store.scope, link.id);
      previews.set(link.id, token ? await api.groupPreview(auth, token) : { status: 'unavailable' });
    } catch (error) {
      if (error instanceof AccountApiError && error.code === 'invite-unavailable') {
        previews.set(link.id, { status: 'unavailable' });
      } else {
        // A preview outage does not delay revoking cached access or
        // acknowledging writes already confirmed by the group snapshot.
        previewIssue = error;
        break;
      }
    }
  }

  if (stopped()) return;
  const removedShares: string[] = [];
  await store.update(async latest => {
    if (stopped()) return latest;
    const shareKeys: string[] = [];
    for (const [id, token] of Object.entries(shareTokens)) {
      try {
        if (await groupSecrets.read(store.scope, id) !== token) await groupSecrets.write(store.scope, id, token);
        shareKeys.push(id);
      } catch {
        previewIssue ??= new Error('Couldn’t save an invitation securely. monoso will try again.');
      }
    }
    const next = reconcileGroups(latest, snapshot, acknowledged);
    const savedShares = new Set(shareKeys);
    removedShares.push(...latest.shareKeys.filter(id => !savedShares.has(id)));
    const links: SavedInvite[] = next.links.map(link => previews.has(link.id) ? { ...link, preview: previews.get(link.id) } : link);
    return { ...next, links, shareKeys, feedback: [...next.feedback, ...feedback], lastSyncedAt: Date.now() };
  });
  await Promise.all(removedShares.map(id => groupSecrets.remove(store.scope, id).catch(() => {})));
  if (previewIssue) throw previewIssue;
}
