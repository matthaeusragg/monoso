import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { AccountApiError, createAccountApi, type AccountUser, type Credentials } from '@/services/account/api';
import { emptyDataset, importDataset, sameData, type Dataset } from '@/services/account/dataset';
import { clearSession, nativeAccounts, readSession, saveSession, type SavedSession } from '@/services/account/secure-session';

const storageKey = 'monoso.datasets.v1';
const legacyKeys = ['transactions', 'categories', 'settings'] as const;
const api = createAccountApi(process.env.EXPO_PUBLIC_MONOSO_ACCOUNT_URL);

type LocalData = {
  guest: Dataset;
  importOperation?: string;
  guestSource?: string;
  account?: { id: string; activationId: string; user: AccountUser; dataset: Dataset; dirty: boolean; cloudLoaded: boolean };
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

function withCloudData(account: NonNullable<LocalData['account']>, user: AccountUser, remote: Dataset) {
  // Merge offline first-run edits when an existing server dataset becomes available.
  const merged = account.dirty && !account.cloudLoaded && !sameData(remote, emptyDataset)
    ? importDataset(remote, account.dataset, randomUUID())
    : account.dirty ? account.dataset : remote;
  const dataset = account.dirty && !sameData(account.dataset.settings, emptyDataset.settings)
    ? { ...merged, settings: account.dataset.settings }
    : merged;
  return { ...account, user, dataset, cloudLoaded: true };
}

const expired = (error: unknown) => error instanceof AccountApiError && error.status === 401;
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';

function useAccountState() {
  const [local, setLocal] = useState<LocalData>({ guest: emptyDataset });
  const state = useRef(local);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  const [session, setSession] = useState<SavedSession | null>(null);
  const [pending, setPending] = useState<Credentials | null>(null);
  const [busy, setBusy] = useState(false);
  const operationLock = useRef(false);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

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
            const needsCloud = user.emailVerified && !savedLocal.account.cloudLoaded;
            const account = needsCloud
              ? withCloudData(savedLocal.account, user, await api.load(restored.token))
              : { ...savedLocal.account, user };
            if (!mounted) return;
            await commit({ ...savedLocal, account });
            if (mounted) setSession(restored);
          }
        }
      } catch (error) {
        if (!mounted) return;
        if (restored && savedLocal.account?.activationId === restored.activationId && !expired(error) && !restored.closing) {
          setSession(restored);
          setNotice('You’re viewing account data saved on this device. Try again when you’re online.');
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
  const guestHasData = !sameData(local.guest, emptyDataset);
  const dataset = account && !session?.deletion && !session?.closing ? account.dataset : local.guest;

  async function run<T>(action: () => Promise<T>) {
    if (operationLock.current) return;
    operationLock.current = true;
    setBusy(true);
    setNotice('');
    try {
      return await action();
    } finally {
      operationLock.current = false;
      setBusy(false);
    }
  }

  function update<K extends keyof Dataset>(key: K, value: SetStateAction<Dataset[K]>) {
    if (!ready || operationLock.current || session?.deletion || session?.closing) return;
    const current = state.current;
    const target = account && current.account ? current.account.dataset : current.guest;
    const next = typeof value === 'function' ? value(target[key]) : value;
    if (sameData(target[key], next)) return;
    const updated = { ...target, [key]: next };
    const newState: LocalData = account && current.account
      ? { ...current, account: { ...current.account, dataset: updated, dirty: true } }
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
    let cloud = emptyDataset;
    if (choice === 'import') {
      // Persist both IDs before upload so a retry can safely resume the same import.
      const operation = current.importOperation ?? randomUUID();
      const source = current.guestSource ?? randomUUID();
      await commit({ ...current, importOperation: operation, guestSource: source });
      cloud = await api.importGuest(saved.token, operation, source, current.guest);
    } else if (credentials.user.emailVerified) {
      cloud = await api.load(saved.token);
    }
    const dataset = existing?.dirty
      ? choice === 'import'
        ? importDataset(existing.dataset, cloud, randomUUID())
        : existing.dataset
      : cloud;
    await saveSession(saved);
    await commit({
      guest: emptyDataset,
      account: { id: saved.accountId, activationId: saved.activationId, user: credentials.user, dataset, dirty: existing?.dirty ?? false,
        cloudLoaded: credentials.user.emailVerified },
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
        const remote = await api.load(session.token);
        await commit({ ...state.current, account: withCloudData(account, verified, remote) });
      }
    });
  }

  async function close(saved: SavedSession) {
    const closing = { ...saved, closing: true };
    await saveSession(closing);
    setSession(closing);
    await commit({ guest: emptyDataset });
    await clearSession();
    setSession(null);
  }

  function signOut(discard: boolean) {
    return run(async () => {
      if (!session || session.deletion) return;
      if (account?.dirty && !discard) throw new Error('Confirm that you want to discard changes saved only on this device.');
      if (!session.closing) await api.signOut(session.token);
      await close(session);
    });
  }

  function changePassword(email: string, code: string, password: string) {
    return run(async () => {
      await api.reset(email, code, password);
      if (session) await close(session);
    });
  }

  function deleteAccount(password?: string) {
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
        const result = await api.deleteAccount(saved.token, deletion, password);
        if (result.status === 'deleted') await close(saved);
        if (result.status === 'confirmation-required') {
          throw new AccountApiError(400, 'Enter your current password to confirm deletion.');
        }
      } catch (error) {
        if (error instanceof AccountApiError && [400, 401, 429, 501].includes(error.status)) {
          const restored: SavedSession = { ...saved, deletion: undefined };
          await saveSession(restored);
          setSession(restored);
        }
        throw error;
      }
    });
  }

  return {
    ready, notice, dataset, update, user, pending: pending?.user, guestHasData, busy,
    deletionPending: !!session?.deletion, closing: !!session?.closing, dirty: account?.dirty ?? false,
    enabled: nativeAccounts && !!process.env.EXPO_PUBLIC_MONOSO_ACCOUNT_URL,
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
