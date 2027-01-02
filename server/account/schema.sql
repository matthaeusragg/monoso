BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE SCHEMA IF NOT EXISTS monoso;
REVOKE ALL ON SCHEMA monoso FROM PUBLIC;

CREATE TABLE IF NOT EXISTS monoso.datasets (
    user_id uuid PRIMARY KEY REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
    revision uuid NOT NULL DEFAULT gen_random_uuid(),
    settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object')
);

-- The account Function holds a lock on this table for the entire snapshot
-- transaction. Take the exclusive lock before reading any legacy records.
LOCK TABLE monoso.datasets IN ACCESS EXCLUSIVE MODE;
ALTER TABLE monoso.datasets
    ADD COLUMN IF NOT EXISTS revision uuid NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS settings jsonb CHECK (jsonb_typeof(settings) = 'object');

-- Array positions preserve order and allow older data with repeated record IDs.
CREATE TABLE IF NOT EXISTS monoso.categories (
    user_id uuid REFERENCES monoso.datasets(user_id) ON DELETE CASCADE,
    position bigint CHECK (position > 0),
    data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
    id text GENERATED ALWAYS AS (data->>'id') STORED NOT NULL,
    PRIMARY KEY (user_id, position)
);

CREATE TABLE IF NOT EXISTS monoso.transactions (
    user_id uuid REFERENCES monoso.datasets(user_id) ON DELETE CASCADE,
    position bigint CHECK (position > 0),
    data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
    id text GENERATED ALWAYS AS (data->>'id') STORED NOT NULL,
    PRIMARY KEY (user_id, position)
);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_attribute
               WHERE attrelid = 'monoso.datasets'::regclass AND attname = 'dataset' AND NOT attisdropped) THEN
        UPDATE monoso.datasets SET settings = dataset->'settings';

        INSERT INTO monoso.categories (user_id, position, data)
        SELECT d.user_id, r.position, r.data
        FROM monoso.datasets d
        CROSS JOIN LATERAL jsonb_array_elements(d.dataset->'categories') WITH ORDINALITY AS r(data, position);

        INSERT INTO monoso.transactions (user_id, position, data)
        SELECT d.user_id, r.position, r.data
        FROM monoso.datasets d
        CROSS JOIN LATERAL jsonb_array_elements(d.dataset->'transactions') WITH ORDINALITY AS r(data, position);

        -- Compare the reconstructed arrays before discarding the legacy column.
        IF EXISTS (
            SELECT 1 FROM monoso.datasets d
            WHERE d.dataset->'categories' IS DISTINCT FROM COALESCE((
                SELECT jsonb_agg(c.data ORDER BY c.position) FROM monoso.categories c WHERE c.user_id = d.user_id
            ), '[]'::jsonb)
            OR d.dataset->'transactions' IS DISTINCT FROM COALESCE((
                SELECT jsonb_agg(t.data ORDER BY t.position) FROM monoso.transactions t WHERE t.user_id = d.user_id
            ), '[]'::jsonb)
        ) THEN
            RAISE EXCEPTION 'Account records did not match the legacy datasets';
        END IF;

        ALTER TABLE monoso.datasets DROP COLUMN dataset;
    END IF;
END $$;

ALTER TABLE monoso.datasets ALTER COLUMN settings SET NOT NULL;

CREATE TABLE IF NOT EXISTS monoso.imports (
    user_id uuid REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
    operation uuid NOT NULL,
    PRIMARY KEY (user_id, operation)
);

-- Receipts survive identity deletion so the originating device can recover
-- when the response is lost. No identity or expense data remains on completion.
CREATE TABLE IF NOT EXISTS monoso.deletions (
    operation uuid PRIMARY KEY,
    session_digest text NOT NULL,
    user_id uuid,
    completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS deletions_pending_user ON monoso.deletions (user_id) WHERE user_id IS NOT NULL;

COMMIT;
