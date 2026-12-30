import { storedCategoryColor } from '../../constants/categoryColors';
import categories from '../../data/default_categories.json';
import settings from '../../data/default_settings.json';
import { Category, Settings, Transaction } from '../../types/models';

export interface Dataset {
  categories: Category[];
  transactions: Transaction[];
  settings: Settings;
}

export const emptyDataset: Dataset = {
  categories: categories.categories.map(({ colorPreset, ...category }) => ({
    ...category,
    color: storedCategoryColor(colorPreset),
  })),
  transactions: [],
  settings: settings.settings as Settings,
};

export function sameData(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left) as (keyof typeof left)[];
  return Array.isArray(left) === Array.isArray(right)
    && keys.length === Object.keys(right).length
    && keys.every(key => Object.hasOwn(right, key) && sameData(left[key], right[key]));
}

function addRecords<T extends { id: string }>(existing: T[], incoming: T[], operation: string) {
  const records = new Map(existing.map(record => [record.id, record]));
  const ids = new Map<string, string>();
  for (const record of incoming) {
    let candidate = record;
    let suffix = 0;
    while (records.has(candidate.id) && !sameData(records.get(candidate.id), candidate)) {
      candidate = { ...record, id: `${operation}:${record.id}:${++suffix}` };
    }
    records.set(candidate.id, candidate);
    ids.set(record.id, candidate.id);
  }
  return { records: [...records.values()], ids };
}

export function importDataset(existing: Dataset | null, incoming: Dataset, operation: string): Dataset {
  if (!existing) return incoming;
  const categories = addRecords(existing.categories, incoming.categories, operation);
  const transactions = incoming.transactions.map(record => {
    const categoryId = record.category_id && categories.ids.get(record.category_id);
    return categoryId ? { ...record, category_id: categoryId } : record;
  });
  return {
    categories: categories.records,
    transactions: addRecords(existing.transactions, transactions, operation).records,
    settings: existing.settings,
  };
}
