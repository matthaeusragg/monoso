import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { AppState } from 'react-native';
import { AccountApiError, createAccountApi, type AccountUser, type Credentials } from '@/services/account/api';
import { emptyDataset, sameData, type Dataset } from '@/services/account/dataset';
import { clearSession, nativeAccounts, readSession, saveSession, type SavedSession } from '@/services/account/secure-session';
import { editDataset, exchangeDataset, reconcileDataset, type DatasetCache } from '@/services/account/sync';
import { clearAccountGroups, useGroupSync } from './group-sync';

const storageKey = 'monoso.datasets.v1';
const legacyKeys = ['transactions', 'categories', 'settings'] as const;
const api = createAccountApi(process.env.EXPO_PUBLIC_MONOSO_ACCOUNT_URL);
const refreshInterval = 60_000;
type LocalAccount = DatasetCache & {
  id: string;
  activationId: string;
  user: AccountUser;
  lastSyncedAt?: number;
  lastAttemptAt?: number;
};

type LocalData = {
  guest: Dataset;
  importOperation?: string;
  guestSource?: string;
  account?: LocalAccount;
};

async function loadLocal(): Promise<LocalData> {
  // Move older installs into one atomic storage record before account mode is available.
  const saved = await AsyncStorage.getItem(storageKey);
  if (saved) {
    await AsyncStorage.multiRemove([...legacyKeys]);
    return JSON.parse(saved);
  }
  const guest = { ...emptyDataset };
  for (const [key, value] of await AsyncStorage.multiGet([...legacyKeys])) {
    if (value !== null) Object.assign(guest, { [key]: JSON.parse(value) });
  }
  const local = { guest };
  await AsyncStorage.setItem(storageKey, JSON.stringify(local));
  await AsyncStorage.multiRemove([...legacyKeys]);
  return local;
}

const expired = (error: unknown) => error instanceof AccountApiError && error.status === 401;
const syncUnavailable = (error: unknown) => error instanceof AccountApiError && error.status === 404;
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
const isForeground = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

function useAccountState() {
  const [local, setLocal] = useState<LocalData>({ guest: emptyDataset });
  const state = useRef(local);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [syncNotice, setSyncNotice] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [nextAttemptAt, setNextAttemptAt] = useState<number>();
  const [foreground, setForeground] = useState(isForeground);
  const [session, setSession] = useState<SavedSession | null>(null);
  const [pending, setPending] = useState<Credentials | null>(null);
  const [busy, setBusy] = useState(false);
  const operationLock = useRef(false);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const syncFlight = useRef<Promise<void> | null>(null);
  const syncControls = useRef<{ now: () => void; soon: () => void } | null>(null);

  const showLocal = useCallback((value: LocalData) => {
    state.current = value;
    setLocal(value);
  }, []);

  const persist = useCallback((value: LocalData) => {
    const write = writeQueue.current.catch(() => {}).then(() => AsyncStorage.setItem(storageKey, JSON.stringify(value)));
    writeQueue.current = write;
    return write;
  }, []);

  const commit = useCallback(async (value: LocalData) => {
    await persist(value);
    showLocal(value);
  }, [persist, showLocal]);

  useEffect(() => {
    let mounted = true;
    async function restore() {
      let restored: SavedSession | null = null;
      let savedLocal: LocalData;
      try {
        savedLocal = await loadLocal();
        if (!mounted) return;
        showLocal(savedLocal);
      } catch {
        if (mounted) setNotice('Couldn’t load your device data. Restart monoso before making changes.');
        return;
      }

      try {
        restored = await readSession();
        if (!mounted) return;
        if (restored?.closing) {
          setSession(restored);
          await clearAccountGroups(restored.accountId);
          await commit({ guest: emptyDataset });
          await clearSession();
          if (mounted) setSession(null);
        } else if (restored && savedLocal.account?.activationId === restored.activationId) {
          if (restored.deletion) {
            setSession(restored);
          } else {
            const user = await api.session(restored.token);
            if (!mounted) return;
            if (user.id !== restored.accountId || (savedLocal.account.cloudLoaded && !user.emailVerified)) return;
            await commit({ ...savedLocal, account: { ...savedLocal.account, user } });
            if (mounted) setSession(restored);
          }
        }
      } catch (error) {
        if (!mounted) return;
        if (restored && savedLocal.account?.activationId === restored.activationId && !expired(error) && !restored.closing) {
          setSession(restored);
          if (!savedLocal.account.user.emailVerified) {
            setNotice('You’re viewing account data saved on this device. Try again when you’re online.');
          }
        } else {
          setNotice(errorText(error));
        }
      } finally {
        if (mounted) setReady(true);
      }
    }
    void restore();
    return () => { mounted = false; };
  }, [commit, showLocal]);

  const account = session && local.account?.activationId === session.activationId ? local.account : null;
  const user = account?.user ?? null;
  const enabled = nativeAccounts && !!process.env.EXPO_PUBLIC_MONOSO_ACCOUNT_URL;
  const groups = useGroupSync(api, ready && !session?.closing && !session?.deletion, enabled,
    session ? { id: session.accountId, token: session.token } : null, busy, async token => {
      if (session?.token !== token) return;
      setSession(null);
      setSyncNotice('');
      setNotice('Your session has ended. Sign in again.');
      await clearSession().catch(() => {});
    });
  const dirty = account?.dirty ?? false;
  const canSync = ready && !!user?.emailVerified && !session?.deletion && !session?.closing;
  const guestHasData = !sameData(local.guest, emptyDataset);
  const dataset = account && !session?.deletion && !session?.closing ? account.dataset : local.guest;

  useEffect(() => {
    if (!nativeAccounts) return;
    const subscription = AppState.addEventListener('change', status => {
      setForeground(status === 'active');
      if (status !== 'active') setNextAttemptAt(undefined);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!canSync || !foreground || !session || busy) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 2_000;
    const saved = session;
    const latest = () => state.current.account?.activationId === saved.activationId ? state.current.account : undefined;

    async function exchange() {
      let attempted = false;
      try {
        const initial = latest();
        if (!initial) return;
        // Wait for edits to reach device storage so a restart can recover an interrupted upload.
        await writeQueue.current.catch(() => persist(state.current));
        await exchangeDataset(initial, (revision, dataset) => {
          const current = latest();
          if (current) {
            attempted = true;
            showLocal({ ...state.current, account: { ...current, lastAttemptAt: Date.now() } });
          }
          return api.sync(saved.token, revision, dataset);
        }, latest, async account => {
          const next = { ...state.current, account: { ...account, lastSyncedAt: account.dirty ? account.lastSyncedAt : Date.now() } };
          showLocal(next);
          await persist(next);
        });
        setSyncNotice('');
      } catch (error) {
        if (attempted && latest()) await persist(state.current).catch(() => {});
        if (expired(error)) {
          setSession(null);
          setSyncNotice('');
          setNotice(errorText(error));
          await clearSession().catch(() => {});
        } else if (error instanceof AccountApiError && error.status === 403) {
          const account = latest();
          if (account) {
            const next = { ...state.current, account: { ...account, user: { ...account.user, emailVerified: false } } };
            showLocal(next);
            await persist(next).catch(() => {});
          }
          setSyncNotice('');
        } else if (syncUnavailable(error)) {
          setSyncNotice('Automatic cloud sync is unavailable on this server. Your account changes are saved on this device.');
        } else {
          setSyncNotice(error instanceof AccountApiError && error.status < 500 && error.status !== 429
            ? error.message : 'Cloud sync is temporarily unavailable. monoso will try again automatically.');
        }
        throw error;
      }
    }

    function schedule(delay: number) {
      if (stopped) return;
      clearTimeout(timer);
      setNextAttemptAt(Date.now() + delay);
      timer = setTimeout(tick, delay);
    }

    async function tick() {
      if (stopped) return;
      clearTimeout(timer);
      setNextAttemptAt(undefined);
      if (operationLock.current || !isForeground()) return;
      let delay = refreshInterval;
      try {
        if (!syncFlight.current) {
          setSyncing(true);
          syncFlight.current = exchange().finally(() => {
            syncFlight.current = null;
            setSyncing(false);
          });
        }
        await syncFlight.current;
        retryDelay = 2_000;
        if (latest()?.dirty) delay = 500;
      } catch (error) {
        if (expired(error) || (error instanceof AccountApiError && error.status === 403)) return;
        if (!syncUnavailable(error)) {
          delay = retryDelay;
          retryDelay = Math.min(retryDelay * 2, refreshInterval);
        }
      }
      schedule(delay);
    }

    syncControls.current = {
      now: () => { if (!syncFlight.current) void tick(); },
      soon: () => { if (!syncFlight.current) schedule(500); },
    };
    // On resume, let an unfinished request determine when another attempt can start.
    if (syncFlight.current) void tick();
    else schedule(500);
    return () => {
      stopped = true;
      clearTimeout(timer);
      syncControls.current = null;
    };
  }, [canSync, foreground, session, busy, persist, showLocal]);

  useEffect(() => {
    if (dirty) syncControls.current?.soon();
  }, [dirty]);

  async function run<T>(action: () => Promise<T>) {
    if (operationLock.current) return;
    operationLock.current = true;
    setBusy(true);
    setNextAttemptAt(undefined);
    setNotice('');
    try {
      // Account operations wait for the in-flight response before switching or clearing the cache.
      await Promise.all([syncFlight.current?.catch(() => {}), groups.pause()]);
      return await action();
    } finally {
      groups.resume();
      operationLock.current = false;
      setBusy(false);
    }
  }

  function update<K extends keyof Dataset>(key: K, value: SetStateAction<Dataset[K]>) {
    if (!ready || operationLock.current || session?.deletion || session?.closing) return;
    const current = state.current;
    const active = account && current.account?.activationId === account.activationId ? current.account : undefined;
    if (account && !active) return;
    const target = active?.dataset ?? current.guest;
    const next = typeof value === 'function' ? value(target[key]) : value;
    if (sameData(target[key], next)) return;
    const updated = { ...target, [key]: next };
    const newState: LocalData = active
      ? { ...current, account: { ...active, ...editDataset(active, updated) } }
      : { ...current, guest: updated, importOperation: undefined };
    showLocal(newState);
    void persist(newState).catch(() => setNotice('Couldn’t save your changes on this device. Free space and try again.'));
  }

  async function activate(credentials: Credentials, choice: 'none' | 'import' | 'discard') {
    const current = state.current;
    const existing = current.account?.id === credentials.user.id ? current.account : undefined;
    if (current.account?.dirty && !existing) {
      throw new Error('Another account has changes saved only on this device. Sign in to that account to review them first.');
    }
    const saved: SavedSession = { token: credentials.token, accountId: credentials.user.id, activationId: randomUUID() };
    let cloud;
    if (choice === 'import') {
      // Persist both IDs before upload so a retry can safely resume the same import.
      const operation = current.importOperation ?? randomUUID();
      const source = current.guestSource ?? randomUUID();
      await commit({ ...current, importOperation: operation, guestSource: source });
      cloud = await api.importGuest(saved.token, operation, source, current.guest);
    } else if (credentials.user.emailVerified) {
      cloud = await api.load(saved.token);
    }
    const cache = existing ?? { dataset: emptyDataset, dirty: false, cloudLoaded: false };
    const reconciled = cloud ? reconcileDataset(cache, cloud) : cache;
    await saveSession(saved);
    await commit({
      guest: emptyDataset,
      account: { ...existing, ...reconciled, ...((cloud && !reconciled.dirty) && { lastSyncedAt: Date.now() }),
        id: saved.accountId, activationId: saved.activationId, user: credentials.user },
    });
    setSession(saved);
    setPending(null);
  }

  function authenticate(mode: 'sign-up' | 'sign-in', email: string, password: string) {
    return run(async () => {
      const credentials = await api.authenticate(mode, email, password);
      setPending(credentials);
      const cached = state.current.account;
      if ((!cached?.dirty || cached.id === credentials.user.id) && sameData(state.current.guest, emptyDataset)) {
        await activate(credentials, 'none');
      }
      return credentials;
    });
  }

  const inactiveChanges = !!pending && !!local.account?.dirty && local.account.id !== pending.user.id;

  function discardInactiveChanges() {
    return run(async () => {
      if (!inactiveChanges) return;
      const guestData = { ...state.current };
      delete guestData.account;
      await commit(guestData);
    });
  }

  function finish(choice: 'import' | 'discard' | 'none') {
    return run(async () => {
      if (pending) await activate(pending, choice);
    });
  }

  function cancel() {
    return run(async () => {
      if (!pending) return;
      setPending(null);
      // The unactivated session has never been saved on the device.
      void api.signOut(pending.token).catch(() => {});
    });
  }

  function sendVerification() {
    return run(async () => {
      const token = pending?.token ?? session?.token;
      if (!token) throw new Error('Your session has ended. Sign in again.');
      await api.sendVerification(token);
      return true;
    });
  }

  function verify(code: string) {
    return run(async () => {
      if (pending) {
        const verified = await api.verify(pending.token, code);
        setPending({ ...pending, user: verified });
      } else if (account && session) {
        const verified = await api.verify(session.token, code);
        const current = state.current;
        if (current.account) await commit({ ...current, account: { ...current.account, user: verified } });
      }
    });
  }

  async function close(saved: SavedSession) {
    const closing = { ...saved, closing: true };
    await saveSession(closing);
    setSession(closing);
    await clearAccountGroups(saved.accountId);
    await commit({ guest: emptyDataset });
    await clearSession();
    setSession(null);
    setSyncNotice('');
  }

  function signOut(discard: boolean) {
    return run(async () => {
      if (!session || session.deletion) return;
      if (!discard && (state.current.account?.dirty || await groups.hasPending())) {
        throw new Error('Confirm that you want to discard changes saved only on this device.');
      }
      if (!session.closing) await api.signOut(session.token);
      await close(session);
    });
  }

  function changePassword(email: string, code: string, password: string) {
    return run(async () => {
      await api.reset(email, code, password);
      if (session && (state.current.account?.dirty || await groups.hasPending())) {
        // The password reset revokes the session. Keep pending data for the next sign-in.
        setSession(null);
        setSyncNotice('');
        await clearSession();
      } else if (session) {
        await close(session);
      }
    });
  }

  function deleteAccount(password?: string, allowGroupClosure = false) {
    return run(async () => {
      if (!session) return;
      if (session.closing) {
        await close(session);
        return;
      }
      const deletion = session.deletion ?? randomUUID();
      const saved = { ...session, deletion };
      await saveSession(saved);
      setSession(saved);
      try {
        const result = await api.deleteAccount(saved.token, deletion, password, allowGroupClosure);
        if (result.status === 'deleted') await close(saved);
        if (result.status === 'confirmation-required') {
          throw new AccountApiError(400, 'Enter your current password to confirm deletion.');
        }
        if (result.status === 'group-closure-confirmation-required') {
          throw new AccountApiError(409, result.openBalances
            ? 'One or more groups with open balances will close because you are their last active member.'
            : 'One or more groups will close because you are their last active member.', 'group-closure');
        }
      } catch (error) {
        if (error instanceof AccountApiError && ([400, 401, 429, 501].includes(error.status) || error.code === 'group-closure')) {
          const restored: SavedSession = { ...saved, deletion: undefined };
          await saveSession(restored);
          setSession(restored);
        }
        throw error;
      }
    });
  }

  return {
    ready, notice: notice || syncNotice, dataset, update, user, pending: pending?.user, guestHasData, busy,
    deletionPending: !!session?.deletion, closing: !!session?.closing, dirty: dirty || (!!account && groups.queued), groups,
    sync: account && canSync ? {
      syncing, nextAttemptAt, lastSyncedAt: account.lastSyncedAt, lastAttemptAt: account.lastAttemptAt,
      allSynced: account.cloudLoaded && !dirty && !groups.queued,
      syncNow: () => { syncControls.current?.now(); groups.refresh(); },
    } : undefined,
    enabled,
    authenticate, finish, cancel, sendVerification, verify, signOut, deleteAccount, inactiveChanges, discardInactiveChanges,
    requestReset: (email: string) => run(() => api.requestReset(email)),
    reset: (email: string, code: string, password: string) => run(() => api.reset(email, code, password)),
    changePassword,
  };
}

const AccountContext = createContext<ReturnType<typeof useAccountState> | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const account = useAccountState();
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount must be used within AccountProvider');
  return account;
}

export function useExpenseData<K extends keyof Dataset>(key: K) {
  const account = useAccount();
  return [account.dataset[key], (value: SetStateAction<Dataset[K]>) => account.update(key, value), account.ready] as const;
}
