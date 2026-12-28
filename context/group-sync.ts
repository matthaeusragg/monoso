import { randomUUID } from 'expo-crypto';
import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { AccountApiError, AccountConnectionError, type createAccountApi } from '@/services/account/api';
import { emptyGroups, unsynced, visibleGroups } from '@/services/groups/cache';
import { deviceGuest, groupScheme, groupSecrets, type GuestCredential } from '@/services/groups/credentials';
import { inviteLink, inviteReference, readInviteLink } from '@/services/groups/links';
import { groupStore } from '@/services/groups/local-store';
import { type GroupOperation } from '@/services/groups/model';
import { exchangeGroups } from '@/services/groups/sync';

const interval = 60_000;
const emptyRead = () => null;
const emptySubscribe = () => () => {};
const foregroundNow = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
export const clearAccountGroups = (id: string) => groupStore(`account.${id}`).clear();

type Session = { id: string; token: string };
type SyncIssue = { scope?: string; notice: string; unreachable?: boolean };

export function useGroupSync(api: ReturnType<typeof createAccountApi>, ready: boolean, enabled: boolean,
  session: Session | null, paused: boolean, onExpired: (token: string) => Promise<void>) {
  const network = useNetworkState();
  const disconnected = network.isConnected === false || network.isInternetReachable === false;
  const [guest, setGuest] = useState<GuestCredential>();
  const [issue, setIssue] = useState<SyncIssue>();
  const [foreground, setForeground] = useState(foregroundNow);
  const [visible, setVisible] = useState(0);
  const [nextAttempt, setNextAttempt] = useState<{ scope: string; at: number }>();
  const [syncing, setSyncing] = useState(false);
  const flight = useRef<Promise<void> | null>(null);
  const pauseLock = useRef(false);
  const controls = useRef<((delay?: number) => void) | null>(null);
  const expires = useRef(onExpired);
  useEffect(() => { expires.current = onExpired; }, [onExpired]);

  const scope = session ? `account.${session.id}` : guest ? `guest.${guest.id}` : undefined;
  const currentIssue = issue?.scope === scope ? issue : undefined;
  const token = session?.token;
  const guestSecret = session ? undefined : guest?.secret;
  const store = ready && enabled && scope ? groupStore(scope) : null;
  const cache = useSyncExternalStore(store?.subscribe ?? emptySubscribe, store?.get ?? emptyRead, emptyRead);
  const accountMode = !!session;

  useEffect(() => {
    if (!ready || !enabled || accountMode || guest) return;
    let active = true;
    void deviceGuest().then(value => {
      if (active) setGuest(value);
    }).catch(() => {
      if (active) setIssue({ notice: 'Couldn’t open guest groups on this device. Reopen monoso to try again.' });
    });
    return () => { active = false; };
  }, [ready, enabled, accountMode, guest]);

  useEffect(() => {
    if (!store) return;
    let active = true;
    void store.open().catch(() => {
      if (active) setIssue({ scope: store.scope, notice: 'Couldn’t load your saved groups. Reopen monoso to try again.' });
    });
    return () => { active = false; };
  }, [store]);

  useEffect(() => {
    if (!enabled) return;
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => subscription.remove();
  }, [enabled]);

  const loaded = cache !== null;
  const queued = cache ? unsynced(cache) : false;
  const watch = visible > 0;
  useEffect(() => {
    if (!store || !loaded || !foreground || disconnected || paused) return;
    const activeStore = store;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let backoff = 2_000;

    function schedule(delay = 0) {
      if (stopped || pauseLock.current) return;
      clearTimeout(timer);
      setNextAttempt({ scope: activeStore.scope, at: Date.now() + delay });
      timer = setTimeout(() => { void tick(); }, delay);
    }

    async function tick() {
      if (stopped || pauseLock.current || !store || !foregroundNow()) return;
      setNextAttempt(undefined);
      let delay = interval;
      try {
        if (!flight.current) {
          setSyncing(true);
          flight.current = exchangeGroups(store, api, { token, guest: guestSecret }, () => stopped)
            .finally(() => { flight.current = null; setSyncing(false); });
        }
        await flight.current;
        if (stopped) return;
        setIssue(undefined);
        backoff = 2_000;
        if (!watch && !unsynced(store.get() ?? emptyGroups)) return;
        if (unsynced(store.get() ?? emptyGroups)) delay = 300;
      } catch (error) {
        if (stopped) return;
        if (error instanceof AccountApiError && error.status === 401) {
          if (token) {
            await expires.current(token);
            return;
          }
          setIssue({ scope: store.scope, notice: 'Guest group sync is unavailable. monoso will try again.' });
        } else {
          setIssue({ scope: store.scope, unreachable: error instanceof AccountConnectionError,
            notice: error instanceof Error ? error.message : 'Group sync is temporarily unavailable.' });
        }
        delay = backoff;
        backoff = Math.min(2 * backoff, interval);
      }
      schedule(delay);
    }

    controls.current = delay => {
      if (!flight.current) schedule(delay);
    };
    if (watch || unsynced(store.get() ?? emptyGroups)) schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controls.current = null;
    };
  }, [store, api, token, guestSecret, loaded, foreground, disconnected, watch, paused]);

  const refresh = useCallback(() => controls.current?.(), []);
  const watchGroups = useCallback(() => {
    setVisible(count => count + 1);
    refresh();
    return () => setVisible(count => count - 1);
  }, [refresh]);

  async function pause() {
    pauseLock.current = true;
    await flight.current?.catch(() => {});
  }

  function resume() {
    pauseLock.current = false;
  }

  function writable() {
    if (!store || !store.get() || paused || pauseLock.current) {
      throw new Error('Wait for your groups to finish loading.');
    }
    return store;
  }

  async function enqueue(operation: GroupOperation) {
    await writable().update(current => ({ ...current, queue: [...current.queue, operation] }));
    controls.current?.(200);
  }

  async function saveInvite(input: string) {
    const target = writable();
    const credential = readInviteLink(input, groupScheme);
    const ref = inviteReference(credential)!;
    let id = randomUUID();
    await target.update(async current => {
      const existing = current.links.find(link => link.groupId === ref.groupId && link.inviteId === ref.inviteId);
      if (existing) {
        id = existing.id;
        // Allow a valid copy to replace a mistyped link without discarding
        // a previously verified preview or an in-flight submission.
        if (existing.preview?.status !== 'unavailable' || credential === await groupSecrets.read(target.scope, id)) {
          return current;
        }
        await groupSecrets.write(target.scope, id, credential);
        return { ...current, links: current.links.map(link => link.id === id ? { ...link, preview: undefined } : link) };
      }
      await groupSecrets.write(target.scope, id, credential);
      return { ...current, links: [...current.links, { id, ...ref }] };
    });
    controls.current?.(200);
    return id;
  }

  async function removeInvite(id: string) {
    const target = writable();
    await target.update(current => {
      const link = current.links.find(saved => saved.id === id);
      if (!link) return current;
      if (current.queue.some(op => op.kind === 'join' && op.groupId === link.groupId && op.inviteId === link.inviteId)) {
        throw new Error('Wait for the queued claim to sync before removing this link.');
      }
      return { ...current, links: current.links.filter(saved => saved.id !== id) };
    });
    await groupSecrets.remove(target.scope, id);
  }

  async function getShareLink(groupId: string, inviteId: string) {
    const target = writable();
    const key = `${groupId}.${inviteId}`;
    const current = target.get();
    const invite = current && visibleGroups(current).find(group => group.id === groupId && !group.leaving)
      ?.invites.find(item => item.id === inviteId);
    const credential = invite?.status === 'available' && invite.expiresAt > Date.now() && current?.shareKeys.includes(key)
      ? await groupSecrets.read(target.scope, key) : null;
    if (!credential) throw new Error('Sync this invitation before sharing it.');
    return inviteLink(groupScheme, credential);
  }

  async function dismissFeedback(id: string) {
    await writable().update(current => ({ ...current, feedback: current.feedback.filter(item => item.id !== id) }));
  }

  async function hasPending() {
    if (!store) return false;
    await store.open();
    return unsynced(store.get() ?? emptyGroups);
  }

  return {
    enabled, scope, loaded, notice: currentIssue?.notice, offline: enabled && (disconnected || !!currentIssue?.unreachable),
    syncing, queued, nextAttemptAt: foreground && !disconnected && !paused && nextAttempt?.scope === scope
      ? nextAttempt?.at : undefined,
    cache: cache ?? emptyGroups, groups: visibleGroups(cache ?? emptyGroups),
    enqueue, saveInvite, removeInvite, getShareLink, dismissFeedback, watchGroups, refresh,
    pause, resume, hasPending,
  };
}
