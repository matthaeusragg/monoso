import { expect, test } from '@jest/globals';
import { emptyDataset, importDataset, sameData } from '@/services/account/dataset';

const transaction = {
  id: 'transaction-1', name: 'Coffee', amount: '3', timestamp: '2026-12-01',
  handling_type: 'regular', category_id: 'category-1',
};
const category = { id: 'category-1', name: 'Food', color: '#222222', keywords: [] };

test('imports transactions, settings and categories together into an empty account', () => {
  const guest = { ...emptyDataset, transactions: [transaction], categories: [category],
    settings: { ...emptyDataset.settings, defaultCurrency: '£' } };
  expect(importDataset(null, guest, 'import-1')).toEqual(guest);
});

test('preserves existing records and maps the imported transaction to its remapped category', () => {
  const account = { ...emptyDataset, transactions: [transaction], categories: [category] };
  const guest = { ...emptyDataset, transactions: [{ ...transaction, name: 'Train' }],
    categories: [{ ...category, name: 'Travel' }],
    settings: { ...emptyDataset.settings, defaultCurrency: '$' } };
  const merged = importDataset(account, guest, 'import-1');
  expect(merged.categories[0]).toEqual(category);
  expect(merged.categories[1].name).toBe('Travel');
  expect(merged.transactions[0]).toEqual(transaction);
  expect(merged.transactions[1]).toMatchObject({ name: 'Train', category_id: merged.categories[1].id });
  expect(merged.settings).toEqual(account.settings);
  expect(importDataset(merged, guest, 'import-1')).toEqual(merged);
});

test('compares the real guest dataset independently of JSON field ordering', () => {
  expect(sameData({ a: true, b: null }, { b: null, a: true })).toBe(true);
  expect(sameData(emptyDataset, { ...emptyDataset, transactions: [transaction] })).toBe(false);
  expect(sameData(emptyDataset, { ...emptyDataset, categories: [] })).toBe(false);
});
