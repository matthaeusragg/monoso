import type { AccountDataset, DatasetSyncResult } from './api';
import { emptyDataset, sameData, type Dataset } from './dataset';

export type DatasetCache = {
  dataset: Dataset;
  dirty: boolean;
  cloudLoaded: boolean;
  revision?: string | null;
  base?: Dataset;
};

export function mergeRecords<T extends { id: string }>(base: T[], local: T[], remote: T[]) {
  if (sameData(base, local)) return remote;
  const original = new Map(base.map(record => [record.id, record]));
  const edited = new Map(local.map(record => [record.id, record]));
  const merged = new Map(remote.map(record => [record.id, record]));

  for (const id of original.keys()) {
    if (!edited.has(id)) merged.delete(id);
  }
  for (const [id, record] of edited) {
    if (!sameData(original.get(id), record)) merged.set(id, record);
  }

  const originalOrder = base.filter(record => edited.has(record.id)).map(record => record.id);
  const editedOrder = local.filter(record => original.has(record.id)).map(record => record.id);
  if (sameData(originalOrder, editedOrder)) return [...merged.values()];

  // Keep the intended local reorder and retain records newly added elsewhere.
  const order = new Set([...edited.keys(), ...merged.keys()]);
  return [...order].map(id => merged.get(id)).filter(record => record !== undefined);
}

export function mergeSettings(base: Dataset['settings'], local: Dataset['settings'], remote: Dataset['settings']) {
  const settings = { ...remote };
  function apply<K extends keyof typeof settings>(key: K) {
    if (!sameData(base[key], local[key])) settings[key] = local[key];
  }
  (Object.keys(local) as (keyof typeof settings)[]).forEach(apply);
  return settings;
}

function mergeDataset(base: Dataset, local: Dataset, remote: Dataset): Dataset {
  return {
    transactions: mergeRecords(base.transactions, local.transactions, remote.transactions),
    categories: mergeRecords(base.categories, local.categories, remote.categories),
    settings: mergeSettings(base.settings, local.settings, remote.settings),
  };
}

function reuseDataset(previous: Dataset, next: Dataset): Dataset {
  const keep = <K extends keyof Dataset>(key: K) => sameData(previous[key], next[key]) ? previous[key] : next[key];
  return { transactions: keep('transactions'), categories: keep('categories'), settings: keep('settings') };
}

export function editDataset(cache: DatasetCache, dataset: Dataset): DatasetCache {
  return { ...cache, dataset, dirty: true, base: cache.dirty ? cache.base : cache.dataset };
}

export function reconcileDataset(cache: DatasetCache, remote: AccountDataset, acknowledged?: Dataset): DatasetCache {
  // Older dirty caches have no baseline. Recover additions and edits without inferring cloud deletions.
  let base = acknowledged ?? cache.base;
  if (!base && cache.dirty) {
    const storedIds = new Set(cache.dataset.categories.map(category => category.id));
    base = cache.cloudLoaded
      ? { ...emptyDataset, categories: emptyDataset.categories.filter(category => storedIds.has(category.id)) }
      : emptyDataset;
  }
  const source = cache.dirty && base ? mergeDataset(base, cache.dataset, remote.dataset) : remote.dataset;
  const dataset = reuseDataset(cache.dataset, source);
  const dirty = !sameData(dataset, remote.dataset);
  return { dataset, dirty, base: dirty ? remote.dataset : undefined, revision: remote.revision, cloudLoaded: true };
}

export async function exchangeDataset<T extends DatasetCache>(
  initial: T,
  exchange: (revision?: string | null, dataset?: Dataset) => Promise<DatasetSyncResult>,
  latest: () => T | undefined,
  apply: (next: T) => Promise<void>,
) {
  const upload = initial.dirty && initial.revision !== undefined;
  const result = await exchange(initial.revision, upload ? initial.dataset : undefined);
  const current = latest();
  if (!current) return;
  if (result.status === 'unchanged') {
    await apply(current);
    return;
  }
  // Changes made during the request still need an upload, even when the previous snapshot was saved.
  await apply({ ...current, ...reconcileDataset(current, result, result.status === 'saved' ? initial.dataset : undefined) });
}
