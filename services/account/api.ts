import type { Dataset } from './dataset';
import type { GroupOperation, GroupSnapshot, HistoryCursor, Preview } from '../groups/model';

export type AccountUser = { id: string; email: string; emailVerified: boolean };
export type Credentials = { user: AccountUser; token: string };
export type DeletionResult = { status: 'pending' | 'deleted' | 'confirmation-required' }
  | { status: 'group-closure-confirmation-required'; openBalances?: boolean };
export type AccountDataset = { dataset: Dataset; revision?: string | null };
export type DatasetSnapshot = Required<AccountDataset>;
export type DatasetSyncResult = { status: 'unchanged' } | ({ status: 'snapshot' | 'saved' } & DatasetSnapshot);

export const recoveryMessage = 'If an account exists for this email, you’ll receive a reset code.';

export function validateEmail(email: string) {
  const value = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254) {
    throw new Error('Enter a valid email address.');
  }
  return value;
}

export function validatePassword(password: string, newPassword = false) {
  if (!password || password.length > 128 || (newPassword && password.length < 8)) {
    throw new Error(newPassword ? 'Enter a password with 8 to 128 characters.' : 'Enter a valid password.');
  }
}

export function validateCode(code: string) {
  const value = code.trim();
  if (!/^\d{6}$/.test(value)) throw new Error('Enter the six-digit code from your email.');
  return value;
}

export class AccountApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export class AccountConnectionError extends Error {}

function readDataset(result: Dataset | DatasetSnapshot): AccountDataset {
  if (typeof result === 'object' && result !== null) {
    // Older Functions return the dataset directly, even when asked for a revision.
    const snapshot = 'dataset' in result ? result : { dataset: result };
    const { dataset } = snapshot;
    if (Array.isArray(dataset?.transactions) && Array.isArray(dataset?.categories) && dataset.settings) return snapshot;
  }
  throw new Error('Couldn’t confirm your account data. Try again.');
}

export function createAccountApi(baseUrl: string | undefined, fetcher = fetch) {
  async function request<T>(path: string, body: object = {}, token?: string): Promise<T> {
    if (!baseUrl?.startsWith('https://')) {
      throw new Error('Accounts are unavailable in this build. You can continue as a guest.');
    }
    let response: Response;
    let result;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    try {
      response = await fetcher(`${baseUrl.replace(/\/$/, '')}/${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      result = await response.json().catch(() => null);
    } catch {
      throw new AccountConnectionError('Couldn’t reach monoso. Check your connection and try again.');
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok || !result) {
      throw new AccountApiError(response.status, result?.message ?? 'The account service is temporarily unavailable. Try again.', result?.code);
    }
    return result;
  }

  return {
    authenticate: (mode: 'sign-up' | 'sign-in', email: string, password: string) =>
      request<Credentials>(mode, { email: validateEmail(email), password }),
    session: (token: string) => request<AccountUser>('session', {}, token),
    signOut: (token: string) => request('sign-out', {}, token),
    requestReset: async (email: string) => {
      await request('request-reset', { email: validateEmail(email) });
      return recoveryMessage;
    },
    reset: (email: string, otp: string, password: string) =>
      request('reset', { email: validateEmail(email), otp: validateCode(otp), password }),
    sendVerification: (token: string) => request('send-verification', {}, token),
    verify: (token: string, otp: string) =>
      request<AccountUser>('verify', { otp: validateCode(otp) }, token),
    load: async (token: string) => readDataset(await request<Dataset | DatasetSnapshot>('dataset', { versioned: true }, token)),
    sync: (token: string, revision?: string | null, dataset?: Dataset) =>
      request<DatasetSyncResult>('sync', { revision, dataset }, token),
    importGuest: async (token: string, operation: string, source: string, dataset: Dataset) =>
      readDataset(await request<Dataset | DatasetSnapshot>('import', { operation, source, dataset, versioned: true }, token)),
    deleteAccount: (token: string, operation: string, password?: string, allowGroupClosure = false) =>
      request<DeletionResult>('delete', { operation, password, allowGroupClosure }, token),
    groups: (auth: { token?: string; guest?: string }, history: Record<string, HistoryCursor>) =>
      request<GroupSnapshot & { shareTokens: Record<string, string> }>('groups', { guest: auth.guest, history }, auth.token),
    groupChange: (auth: { token?: string; guest?: string }, operation: GroupOperation, invite?: string) =>
      request<{ status: 'committed' }>('group-change', { guest: auth.guest, operation, invite }, auth.token),
    groupPreview: (auth: { token?: string; guest?: string }, invite: string) =>
      request<Preview>('group-preview', { guest: auth.guest, invite }, auth.token),
  };
}
