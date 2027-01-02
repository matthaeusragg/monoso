import { expect, jest, test } from '@jest/globals';
import { emptyDataset, type Dataset } from '@/services/account/dataset';
import { editDataset, exchangeDataset, reconcileDataset, type DatasetCache } from '@/services/account/sync';
import type { DatasetSyncResult } from '@/services/account/api';

const transaction = (id: string, name = id) => ({ id, name, amount: '10', timestamp: '2026-12-26', handling_type: 'regular' });
const category = (id: string) => ({ id, name: id, color: '#000000', keywords: [] });
const original: Dataset = {
  transactions: [transaction('edit'), transaction('delete'), transaction('untouched')],
  categories: [category('a'), category('b')],
  settings: emptyDataset.settings,
};
const cache: DatasetCache = { dataset: original, dirty: false, cloudLoaded: true, revision: 'r1' };

test('a stale upload reconciles record edits, deletions, ordering and per-field settings', async () => {
  const offline: Dataset = {
    transactions: [transaction('edit', 'Local edit'), transaction('untouched'), transaction('local')],
    categories: [category('b'), category('a')],
    settings: { ...original.settings, periodLength: 'weekly' },
  };
  const cloud: Dataset = {
    transactions: [transaction('edit', 'Cloud edit'), transaction('delete'), transaction('untouched', 'Edited elsewhere'), transaction('remote')],
    categories: [{ ...category('a'), color: '#ffffff' }, category('b'), category('c')],
    settings: { ...original.settings, defaultCurrency: '£' },
  };
  let latest = editDataset(cache, offline);
  const send = jest.fn<(revision?: string | null, dataset?: Dataset) => Promise<DatasetSyncResult>>()
    .mockResolvedValueOnce({ status: 'snapshot', dataset: cloud, revision: 'r2' })
    .mockImplementationOnce(async (_revision, dataset) => ({ status: 'saved', dataset: dataset!, revision: 'r3' }));
  const sync = () => exchangeDataset(latest, send, () => latest, async next => { latest = next; });

  await sync();
  expect(send).toHaveBeenNthCalledWith(1, 'r1', offline);
  expect(latest).toMatchObject({ dirty: true, revision: 'r2', dataset: {
    transactions: [transaction('edit', 'Local edit'), transaction('untouched', 'Edited elsewhere'), transaction('remote'), transaction('local')],
    categories: [category('b'), { ...category('a'), color: '#ffffff' }, category('c')],
    settings: { periodLength: 'weekly', defaultCurrency: '£' },
  } });
  await sync();
  expect(send).toHaveBeenNthCalledWith(2, 'r2', latest.dataset);
  expect(latest).toMatchObject({ dirty: false, revision: 'r3', base: undefined });
});

test('an acknowledgement preserves edits made during the upload, including a local undo', async () => {
  const first = { ...original, transactions: [...original.transactions, transaction('new')] };
  let latest = editDataset(cache, first);
  const during = { ...original, settings: { ...original.settings, periodLength: 'yearly' as const } };
  await exchangeDataset(latest, async (_revision, dataset) => {
    latest = editDataset(latest, during);
    return { status: 'saved', dataset: dataset!, revision: 'r2' };
  }, () => latest, async next => { latest = next; });
  expect(latest).toMatchObject({ dataset: during, dirty: true, base: first, revision: 'r2' });
});

test('a lost response keeps edits durable and a retry recognizes the saved dataset', async () => {
  const edited = { ...original, transactions: [transaction('offline')] };
  const saved = editDataset(cache, edited);
  const apply = jest.fn<(next: DatasetCache) => Promise<void>>().mockResolvedValue(undefined);
  await expect(exchangeDataset(saved, async () => { throw new Error('offline'); }, () => saved, apply)).rejects.toThrow('offline');
  expect(apply).not.toHaveBeenCalled();

  const restored: DatasetCache = JSON.parse(JSON.stringify(saved));
  await exchangeDataset(restored, async () => ({ status: 'snapshot', dataset: edited, revision: 'r2' }), () => restored, apply);
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ dirty: false, dataset: edited, revision: 'r2' }));
});

test('a refreshed cloud snapshot retains offline edits and recovers legacy caches without inferring deletions', () => {
  const remote = { dataset: original, revision: 'r1' };
  const offline = { ...emptyDataset, settings: { ...emptyDataset.settings, periodLength: 'weekly' as const } };
  expect(reconcileDataset(editDataset({ dataset: emptyDataset, dirty: false, cloudLoaded: false }, offline), remote))
    .toMatchObject({ dirty: true, dataset: { ...original, settings: offline.settings } });

  const old = { ...original, transactions: [transaction('edit', 'Old local edit')] };
  expect(reconcileDataset({ dataset: old, dirty: true, cloudLoaded: true }, remote)).toMatchObject({
    dirty: true, dataset: { transactions: [transaction('edit', 'Old local edit'), ...original.transactions.slice(1)] },
  });
});

test('a response for a cache that is no longer active is ignored', async () => {
  const apply = jest.fn<(next: DatasetCache) => Promise<void>>();
  await exchangeDataset(cache, async () => ({ status: 'snapshot', dataset: emptyDataset, revision: 'r2' }), () => undefined, apply);
  expect(apply).not.toHaveBeenCalled();
});

test('a successful unchanged check confirms the latest state without clearing an edit made during the request', async () => {
  const edited = editDataset(cache, { ...original, transactions: [...original.transactions, transaction('new')] });
  const apply = jest.fn<(next: DatasetCache) => Promise<void>>().mockResolvedValue(undefined);
  await exchangeDataset(cache, async () => ({ status: 'unchanged' }), () => edited, apply);
  expect(apply).toHaveBeenCalledWith(edited);
  expect(edited.dirty).toBe(true);
});

test('edits made after signing in on an older Function survive until revisioned sync becomes available', async () => {
  const legacy = reconcileDataset(cache, { dataset: original });
  const edited = { ...original, transactions: original.transactions.filter(record => record.id !== 'delete') };
  const pending = editDataset(legacy, edited);
  const remote = { ...original, transactions: [...original.transactions, transaction('remote')] };
  const exchange = jest.fn<(revision?: string | null, dataset?: Dataset) => Promise<DatasetSyncResult>>()
    .mockResolvedValue({ status: 'snapshot', revision: 'r2', dataset: remote });
  const apply = jest.fn<(next: DatasetCache) => Promise<void>>().mockResolvedValue(undefined);

  await exchangeDataset(pending, exchange, () => pending, apply);

  expect(exchange).toHaveBeenCalledWith(undefined, undefined);
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({
    dirty: true, revision: 'r2', dataset: { ...edited, transactions: [...edited.transactions, transaction('remote')] },
  }));
});
