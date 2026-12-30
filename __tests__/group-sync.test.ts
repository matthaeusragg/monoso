import { beforeEach, expect, jest, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { redirectSystemPath } from '../app/+native-intent';
import { AccountApiError, type createAccountApi } from '../services/account/api';
import { historyCursors, reconcileGroups, visibleGroups, type QueuedGroupOperation } from '../services/groups/cache';
import { balanceLabels, emptyLedger, type ExpenseInput } from '../services/groups/ledger';
import { groupStore } from '../services/groups/local-store';
import { groupInviteScheme, inviteLink, readInviteLink } from '../services/groups/links';
import { groupName, type Group, type GroupOperation } from '../services/groups/model';
import { exchangeGroups } from '../services/groups/sync';

const mockFiles = new Map<string, string>();
const mockSecrets = new Map<string, string>();
const mockWrite = jest.fn(async (key: string, saved: string) => { mockFiles.set(key, saved); });

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockFiles.get(key) ?? null,
    setItem: (key: string, value: string) => mockWrite(key, value),
    removeItem: async (key: string) => { mockFiles.delete(key); },
  },
}));
jest.mock('../services/groups/credentials', () => ({
  groupScheme: 'monoso-dev',
  groupSecrets: {
    read: async (scope: string, id: string) => mockSecrets.get(`${scope}.${id}`) ?? null,
    write: async (scope: string, id: string, value: string) => { mockSecrets.set(`${scope}.${id}`, value); },
    remove: async (scope: string, id: string) => { mockSecrets.delete(`${scope}.${id}`); },
  },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

type Api = Pick<ReturnType<typeof createAccountApi>, 'groups' | 'groupChange' | 'groupPreview'>;
function groupApi() {
  return {
    groups: jest.fn<Api['groups']>().mockResolvedValue({ groups: [], requests: [], shareTokens: {} }),
    groupChange: jest.fn<Api['groupChange']>().mockResolvedValue({ status: 'committed' }),
    groupPreview: jest.fn<Api['groupPreview']>(),
  };
}

const stop = () => false;
const auth = { token: 'test-account-session' };
const creator = { id: randomUUID(), name: 'Owner' };
const groupId = randomUUID();
const create: GroupOperation = { id: randomUUID(), groupId, kind: 'create', name: 'Trip', member: creator };
const rename: GroupOperation = { id: randomUUID(), groupId, kind: 'rename-group', name: 'Edited while syncing' };
const confirmed: Group = { id: groupId, name: 'Trip', me: creator.id, requireApproval: false, invites: [],
  members: [{ ...creator, status: 'active' }], history: randomUUID(),
  activity: [{ operation: create.id, order: 1, savedAt: 1234, actor: creator, changes: [{ action: 'Created the group' }] }],
};

beforeEach(() => {
  mockFiles.clear();
  mockSecrets.clear();
  mockWrite.mockClear();
});

test('offline creation and its follow-up edits persist across a restart and stay in the original identity', async () => {
  const scope = `account.${randomUUID()}`;
  const store = groupStore(scope);
  await store.open();
  await store.update(cache => ({ ...cache, queue: [create, rename] }));
  let restarted!: ReturnType<typeof groupStore>;
  jest.isolateModules(() => {
    const { groupStore: reopened } = jest.requireActual<typeof import('../services/groups/local-store')>('../services/groups/local-store');
    restarted = reopened(scope);
  });
  const guest = groupStore(`guest.${randomUUID()}`);
  await Promise.all([restarted.open(), guest.open()]);
  expect(visibleGroups(restarted.get()!)[0]).toMatchObject({
    id: groupId, name: rename.name, pending: true,
    pendingActivity: [expect.objectContaining({ operation: rename.id }), expect.objectContaining({ operation: create.id })],
  });
  expect(visibleGroups(guest.get()!)).toEqual([]);
});

test('snapshot acknowledgement preserves a new edit queued during sync', async () => {
  const store = groupStore(`account.${randomUUID()}`);
  await store.open();
  await store.update(cache => ({ ...cache, queue: [create] }));
  const api = groupApi();
  api.groups.mockImplementation(async () => {
    await store.update(cache => ({ ...cache, queue: [...cache.queue, rename] }));
    return { groups: [confirmed], requests: [], shareTokens: {} };
  });
  await exchangeGroups(store, api, auth, stop);
  expect(api.groupChange).toHaveBeenCalledTimes(1);
  expect(store.get()).toMatchObject({ groups: [confirmed], queue: [rename] });
  expect(visibleGroups(store.get()!)[0]).toMatchObject({ name: rename.name, pending: true, activity: confirmed.activity,
    pendingActivity: [expect.objectContaining({ operation: rename.id })] });
});

test('losing a response retains the original operation until its snapshot commits', async () => {
  const store = groupStore(`account.${randomUUID()}`);
  await store.open();
  await store.update(cache => ({ ...cache, queue: [create] }));
  const api = groupApi();
  api.groupChange.mockRejectedValueOnce(new Error('Response lost'));
  await expect(exchangeGroups(store, api, auth, stop)).rejects.toThrow('Response lost');
  expect(store.get()?.queue).toEqual([create]);
  api.groups.mockResolvedValue({ groups: [confirmed], requests: [], shareTokens: {} });
  await exchangeGroups(store, api, auth, stop);
  expect(api.groupChange.mock.calls).toEqual([[auth, create, undefined], [auth, create, undefined]]);
  expect(visibleGroups(store.get()!)[0]).toMatchObject({ pending: false, pendingActivity: [], activity: confirmed.activity });
});

test('a failed local snapshot write keeps the pending operation and its previously saved data together', async () => {
  const store = groupStore(`account.${randomUUID()}`);
  await store.open();
  await store.update(cache => ({ ...cache, queue: [create] }));
  const api = groupApi();
  api.groups.mockImplementationOnce(async () => {
    mockWrite.mockRejectedValueOnce(new Error('Device storage unavailable'));
    return { groups: [confirmed], requests: [], shareTokens: {} };
  });
  await expect(exchangeGroups(store, api, auth, stop)).rejects.toThrow('Device storage unavailable');
  expect(store.get()).toMatchObject({ queue: [create], groups: [] });
  expect(JSON.parse([...mockFiles.values()][0])).toMatchObject({ queue: [create], groups: [] });
  api.groups.mockResolvedValue({ groups: [confirmed], requests: [], shareTokens: {} });
  await exchangeGroups(store, api, auth, stop);
  expect(store.get()).toMatchObject({ queue: [], groups: [confirmed] });
});

test('revoked access clears cached group content and share credentials even if a preview fails', async () => {
  const scope = `guest.${randomUUID()}`;
  const store = groupStore(scope);
  await store.open();
  const linkId = randomUUID();
  const inviteId = randomUUID();
  const shareId = `${groupId}.${inviteId}`;
  mockSecrets.set(`${scope}.${linkId}`, 'private-join-token');
  mockSecrets.set(`${scope}.${shareId}`, 'private-share-token');
  await store.update(cache => ({ ...cache, groups: [confirmed], queue: [rename], shareKeys: [shareId],
    links: [{ id: linkId, groupId, inviteId }] }));
  const api = groupApi();
  api.groupChange.mockRejectedValueOnce(new AccountApiError(403, 'Access removed.', 'access-ended'));
  api.groupPreview.mockRejectedValueOnce(new AccountApiError(503, 'Preview unavailable.'));
  await expect(exchangeGroups(store, api, { guest: 'device' }, stop)).rejects.toThrow('Preview unavailable.');
  expect(store.get()).toMatchObject({ groups: [], queue: [], shareKeys: [],
    feedback: [{ id: rename.id, message: 'Access removed.', draft: rename.name }] });
  expect(mockSecrets.has(`${scope}.${shareId}`)).toBe(false);
  expect([...mockFiles.values()].join('')).not.toContain('private-');
});

test('a replaced history cursor discards previously cached names instead of appending to the old history', async () => {
  const store = groupStore(`guest.${randomUUID()}`);
  await store.open();
  await store.update(cache => ({ ...cache, groups: [confirmed] }));
  const old = store.get()!;
  const redacted = { ...confirmed, history: randomUUID(), activity: [{ ...confirmed.activity[0],
    actor: { ...creator, name: 'Deleted member' } }] };
  expect(historyCursors(old)[groupId]).toEqual({ history: confirmed.history, order: 1 });
  expect(reconcileGroups(old, { groups: [redacted], requests: [] }, new Set()).groups).toEqual([redacted]);
});

test('a saved full link can reopen after a member changes its limit', async () => {
  const scope = `guest.${randomUUID()}`;
  const store = groupStore(scope);
  const linkId = randomUUID();
  await store.open();
  await store.update(cache => ({ ...cache, links: [{ id: linkId, groupId, inviteId: randomUUID(), preview: { status: 'full' } }] }));
  mockSecrets.set(`${scope}.${linkId}`, 'private-join-token');
  const api = groupApi();
  api.groupPreview.mockResolvedValue({ status: 'available', name: 'Trip', requireApproval: false, members: [] });
  await exchangeGroups(store, api, auth, stop);
  expect(store.get()?.links[0].preview).toMatchObject({ status: 'available' });
});

test('invite links are build-specific and names share the server length and validation rules', () => {
  const token = `${groupId}.${randomUUID()}.${'A'.repeat(43)}`;
  expect(readInviteLink(inviteLink('monoso-dev', token), 'monoso-dev')).toBe(token);
  expect(() => readInviteLink(inviteLink('monoso', token), 'monoso-dev')).toThrow('this version');
  expect(() => readInviteLink(inviteLink('monoso', token + '&extra=value'), 'monoso')).toThrow();
  expect(groupName('  Alex  ')).toBe('Alex');
  expect(groupName('😀')).toBe('😀');
  expect(() => groupName('x'.repeat(81))).toThrow();
  expect(() => groupName('   ')).toThrow();
});

test('invite URLs follow the installed native ID when the Metro manifest has the other variant', () => {
  const token = `${groupId}.${randomUUID()}.${'A'.repeat(43)}`;
  const dev = groupInviteScheme('com.matthaeusragg.monoso.dev', 'monoso');
  const production = groupInviteScheme('com.matthaeusragg.monoso', ['monoso-dev']);
  expect(inviteLink(dev, token)).toBe(`monoso-dev://group-invite?invite=${token}`);
  expect(inviteLink(production, token)).toBe(`monoso://group-invite?invite=${token}`);
  expect(() => readInviteLink(inviteLink(production, token), dev)).toThrow('this version');
  expect(groupInviteScheme(null, ['monoso-dev'])).toBe('monoso-dev');
});

test('cold and warm deep links hand off secure references and reject the other app scheme', async () => {
  const token = `${groupId}.${randomUUID()}.${'A'.repeat(43)}`;
  const path = inviteLink('monoso-dev', token);
  for (const initial of [true, false]) {
    const route = await redirectSystemPath({ path, initial });
    expect(route).toMatch(/^\/group-invite\?incoming=[0-9a-f-]{36}$/);
    expect(route).not.toContain(token);
    const id = route.split('=')[1];
    expect(mockSecrets.get(`incoming.${id}`)).toBe(token);
  }
  expect(await redirectSystemPath({ path: inviteLink('monoso', token), initial: false })).toBe('/group-invite?invalid=1');
  expect(await redirectSystemPath({ path: '/groups', initial: true })).toBe('/groups');
});

const friend = { id: randomUUID(), name: 'Guest' };
const legacyGroup: Group = { ...confirmed, members: [...confirmed.members, { ...friend, status: 'active' }] };
const dinner: ExpenseInput = {
  description: 'Supper', occurredAt: 12, financial: {
    currency: 'EUR', total: 2000, payers: [{ memberId: creator.id, amount: 2000 }],
    split: { method: 'equal', inputs: [{ memberId: creator.id, amount: 0 }, { memberId: friend.id, amount: 0 }] },
  },
};
const addExpense: QueuedGroupOperation = { kind: 'add-expense', id: randomUUID(), groupId, expense: dinner };
const editExpense: QueuedGroupOperation = {
  kind: 'edit-expense', id: randomUUID(), groupId, expenseId: addExpense.id, patch: { description: 'Dinner' },
  expenseDraft: { ...dinner, description: 'Dinner' },
};
const settle: GroupOperation = {
  kind: 'record-payment', id: randomUUID(), groupId, suggested: true,
  payment: { from: friend.id, to: creator.id, amount: 300, currency: 'EUR', occurredAt: 13 },
};

test('a legacy snapshot replays an offline expense, patch, and settlement after restart and reconciles the original IDs', async () => {
  const scope = `account.${randomUUID()}`;
  const store = groupStore(scope);
  await store.open();
  await store.update(cache => ({ ...cache, groups: [legacyGroup] }));
  expect(visibleGroups(store.get()!)[0].ledger).toEqual(emptyLedger);
  await store.update(cache => ({ ...cache, queue: [addExpense, editExpense, settle] }));
  let restarted!: ReturnType<typeof groupStore>;
  jest.isolateModules(() => {
    const { groupStore: reopened } = jest.requireActual<typeof import('../services/groups/local-store')>('../services/groups/local-store');
    restarted = reopened(scope);
  });
  await restarted.open();
  const [optimistic] = visibleGroups(restarted.get()!);
  expect(optimistic.ledger?.expenses[0]).toMatchObject({ description: 'Dinner' });
  expect(optimistic.defaultCurrency).toBe('EUR');
  expect(balanceLabels(optimistic.ledger, creator.id)).toEqual(['You’re owed EUR 7.00']);
  expect(optimistic.pendingActivity.map(entry => entry.operation)).toEqual([settle.id, editExpense.id, addExpense.id]);

  const committed = optimistic.pendingActivity.map((entry, index) => ({ ...entry, order: 4 - index, savedAt: 1235 }));
  const api = groupApi();
  api.groups.mockResolvedValue({
    groups: [{ ...legacyGroup, ledger: optimistic.ledger, defaultCurrency: 'EUR', activity: committed }],
    requests: [], shareTokens: {},
  });
  api.groupChange.mockRejectedValueOnce(new Error('Response lost after save'));
  await expect(exchangeGroups(restarted, api, auth, stop)).rejects.toThrow('Response lost after save');
  expect(restarted.get()?.queue.map(entry => entry.id)).toEqual([addExpense.id, editExpense.id, settle.id]);
  await exchangeGroups(restarted, api, auth, stop);
  expect(api.groupChange.mock.calls.map(([, op]) => op.id)).toEqual([addExpense.id, addExpense.id, editExpense.id, settle.id]);
  expect(api.groupChange.mock.calls[2][1]).not.toHaveProperty('expenseDraft');
  const [synced] = visibleGroups(restarted.get()!);
  expect(synced.pending).toBe(false);
  expect(synced.activity).toEqual([...committed, ...legacyGroup.activity]);
  expect(balanceLabels(synced.ledger, creator.id)).toEqual(['You’re owed EUR 7.00']);
});

test('a rejected suggestion reverts its effect and retains its exact input even when the next snapshot fails', async () => {
  const store = groupStore(`account.${randomUUID()}`);
  await store.open();
  const base = visibleGroups({ ...store.get()!, groups: [legacyGroup], queue: [addExpense] })[0];
  const { ledger } = base;
  await store.update(cache => ({ ...cache, groups: [{ ...legacyGroup, ledger }], queue: [settle] }));
  expect(balanceLabels(visibleGroups(store.get()!)[0].ledger, creator.id)).toEqual(['You’re owed EUR 7.00']);
  const api = groupApi();
  api.groupChange.mockRejectedValueOnce(new AccountApiError(409, 'Review the suggestion.', 'stale-suggestion'));
  api.groups.mockRejectedValueOnce(new Error('Snapshot connection dropped'));
  await expect(exchangeGroups(store, api, auth, stop)).rejects.toThrow('Snapshot connection dropped');
  expect(store.get()).toMatchObject({ queue: [], feedback: [
    { id: settle.id, code: 'stale-suggestion', ledgerDraft: settle },
  ] });
  expect(balanceLabels(visibleGroups(store.get()!)[0].ledger, creator.id)).toEqual(['You’re owed EUR 10.00']);
});

test('loss of access clears all ledger content and drafts before the next snapshot can load', async () => {
  const store = groupStore(`account.${randomUUID()}`);
  await store.open();
  const group = visibleGroups({ ...store.get()!, groups: [legacyGroup], queue: [addExpense] })[0];
  await store.update(cache => ({ ...cache, groups: [group], queue: [editExpense, settle],
    feedback: [{ id: addExpense.id, message: 'Previous draft', ledgerDraft: addExpense }],
  }));
  const api = groupApi();
  api.groupChange.mockRejectedValueOnce(new AccountApiError(403, 'Access removed.', 'access-ended'));
  api.groups.mockRejectedValueOnce(new Error('Snapshot connection dropped'));
  await expect(exchangeGroups(store, api, auth, stop)).rejects.toThrow('Snapshot connection dropped');
  expect(api.groupChange).toHaveBeenCalledTimes(1);
  expect(store.get()).toMatchObject({ groups: [], queue: [], feedback: [{ id: editExpense.id, message: 'Access removed.' }] });
  expect([...mockFiles.values()].join('')).not.toMatch(/Supper|Dinner/);
});
