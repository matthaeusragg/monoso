BEGIN;

CREATE SCHEMA IF NOT EXISTS monoso;
REVOKE ALL ON SCHEMA monoso FROM PUBLIC;

CREATE TABLE IF NOT EXISTS monoso.datasets (
    user_id uuid PRIMARY KEY REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
    dataset jsonb NOT NULL
);

ALTER TABLE monoso.datasets ADD COLUMN IF NOT EXISTS revision uuid NOT NULL DEFAULT gen_random_uuid();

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
