BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE SCHEMA IF NOT EXISTS monoso;
REVOKE ALL ON SCHEMA monoso FROM PUBLIC;

-- The Function serializes changes to one roster and its invitations. A closed
-- row is a tombstone: it reserves the group ID without retaining group data.
CREATE TABLE IF NOT EXISTS monoso.groups (
    id uuid PRIMARY KEY,
    state jsonb CHECK (jsonb_typeof(state) = 'object'),
    history uuid NOT NULL DEFAULT gen_random_uuid(),
    last_order integer NOT NULL DEFAULT 0,
    closed_at timestamptz,
    closed_by_operation uuid,
    CHECK ((state IS NULL) = (closed_at IS NOT NULL AND closed_by_operation IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS groups_members ON monoso.groups USING gin ((state->'members') jsonb_path_ops);
CREATE INDEX IF NOT EXISTS groups_invite_recipients ON monoso.groups USING gin ((state->'invites') jsonb_path_ops);

CREATE TABLE IF NOT EXISTS monoso.group_activity (
    group_id uuid REFERENCES monoso.groups(id),
    event_order integer,
    entry jsonb NOT NULL,
    PRIMARY KEY (group_id, event_order)
);
CREATE TABLE IF NOT EXISTS monoso.group_operations (
    group_id uuid REFERENCES monoso.groups(id),
    identity text,
    operation uuid,
    PRIMARY KEY (group_id, identity, operation)
);
CREATE INDEX IF NOT EXISTS group_operations_identity ON monoso.group_operations (identity);

COMMIT;
