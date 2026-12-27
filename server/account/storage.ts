import type { PoolClient } from '@neondatabase/serverless';
import type { DatasetSnapshot } from '../../services/account/api';
import { emptyDataset, sameData, type Dataset } from '../../services/account/dataset';

type DatasetMetadata = { revision: string } & ({ settings: Dataset['settings'] } | { dataset: Dataset });

export async function readDataset(db: PoolClient, userId: string) {
  // Use the returned column names to detect the layout even for new accounts.
  // The transaction's table lock keeps that layout stable through any write.
  const { rows: [metadata], fields } = await db.query<DatasetMetadata>(
    'SELECT * FROM monoso.datasets WHERE user_id = $1', [userId],
  );
  const legacy = fields.some(field => field.name === 'dataset');
  if (!metadata) return { snapshot: { dataset: emptyDataset, revision: null }, legacy };
  if ('dataset' in metadata) return { snapshot: { dataset: metadata.dataset, revision: metadata.revision }, legacy };

  const { rows: [records] } = await db.query<Pick<Dataset, 'categories' | 'transactions'>>(
    `SELECT
       COALESCE((SELECT jsonb_agg(data ORDER BY position) FROM monoso.categories WHERE user_id = $1), '[]'::jsonb) AS categories,
       COALESCE((SELECT jsonb_agg(data ORDER BY position) FROM monoso.transactions WHERE user_id = $1), '[]'::jsonb) AS transactions`,
    [userId],
  );
  return { snapshot: { dataset: { ...records, settings: metadata.settings }, revision: metadata.revision }, legacy };
}

async function saveRecords(
  db: PoolClient, table: 'categories' | 'transactions', userId: string, records: Dataset['categories' | 'transactions'],
) {
  // Remove positions outside the incoming array and upsert the disjoint set of positions inside it.
  await db.query(
    `WITH removed AS (
       DELETE FROM monoso.${table} WHERE user_id = $1 AND position > jsonb_array_length($2::jsonb)
     )
     INSERT INTO monoso.${table} AS existing (user_id, position, data)
     SELECT $1, position, data FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS r(data, position)
     ON CONFLICT (user_id, position) DO UPDATE SET data = EXCLUDED.data
     WHERE existing.data IS DISTINCT FROM EXCLUDED.data`,
    [userId, JSON.stringify(records)],
  );
}

export async function saveDataset(
  db: PoolClient, userId: string, dataset: Dataset, current: DatasetSnapshot, legacy: boolean,
): Promise<DatasetSnapshot> {
  if (legacy) {
    const { rows: [snapshot] } = await db.query<DatasetSnapshot>(
      `INSERT INTO monoso.datasets (user_id, dataset) VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET dataset = EXCLUDED.dataset, revision = EXCLUDED.revision
       RETURNING dataset, revision`,
      [userId, JSON.stringify(dataset)],
    );
    return snapshot;
  }

  const { rows: [{ revision }] } = await db.query<{ revision: string }>(
    `INSERT INTO monoso.datasets (user_id, settings) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET settings = EXCLUDED.settings, revision = EXCLUDED.revision
     RETURNING revision`,
    [userId, JSON.stringify(dataset.settings)],
  );
  for (const table of ['categories', 'transactions'] as const) {
    if (current.revision === null || !sameData(current.dataset[table], dataset[table])) {
      await saveRecords(db, table, userId, dataset[table]);
    }
  }
  return { dataset, revision };
}
