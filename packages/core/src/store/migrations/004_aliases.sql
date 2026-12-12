-- 004: identity across renames and transfers (FR-025, OT-009) and incremental sync state (ADR-004).
-- An alias is a public id a capability had before; it keeps resolving to the same (`repo_node_id`, `path`).
CREATE TABLE IF NOT EXISTS capability_aliases (
  alias_id     TEXT PRIMARY KEY,
  repo_node_id TEXT NOT NULL REFERENCES repositories (node_id),
  path         TEXT NOT NULL,
  created_at   TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS capability_aliases_target ON capability_aliases (repo_node_id, path);

-- L0 hint saved after each run (totals, newest star, newest push) and the time of the last full reconciliation.
ALTER TABLE sync_state ADD COLUMN hint TEXT NOT NULL DEFAULT '{}';
ALTER TABLE sync_state ADD COLUMN last_full TEXT;
