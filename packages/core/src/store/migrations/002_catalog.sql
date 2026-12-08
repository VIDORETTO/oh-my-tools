-- 002: catalog of repositories and capabilities (plan, "Data").
-- Identity: a repository is its source `node_id`; a capability is (`repo_node_id`, `path`).
-- The public id (`gh:<owner>/<repo>#<path>`) can repeat across node ids over time.
CREATE TABLE IF NOT EXISTS repositories (
  node_id          TEXT PRIMARY KEY,
  source_id        TEXT NOT NULL,
  full_name        TEXT NOT NULL,
  owner            TEXT NOT NULL,
  origin           TEXT NOT NULL CHECK (origin IN ('toolkit', 'owned', 'starred', 'external')),
  is_owned         INTEGER NOT NULL,
  is_starred       INTEGER NOT NULL,
  is_private       INTEGER NOT NULL,
  flags            TEXT NOT NULL DEFAULT '[]',
  head_oid         TEXT,
  readme_oid       TEXT,
  pushed_at        TEXT,
  starred_at       TEXT,
  fork_ahead_by    INTEGER,
  fork_checked_oid TEXT,
  metadata         TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'active',
  first_seen       TEXT NOT NULL,
  last_seen        TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS repositories_full_name ON repositories (full_name);

CREATE TABLE IF NOT EXISTS capabilities (
  repo_node_id TEXT NOT NULL REFERENCES repositories (node_id),
  path         TEXT NOT NULL,
  id           TEXT NOT NULL,
  kind         TEXT NOT NULL,
  name         TEXT NOT NULL,
  origin       TEXT NOT NULL,
  tier         TEXT NOT NULL,
  flags        TEXT NOT NULL DEFAULT '[]',
  card         TEXT NOT NULL,
  card_sha     TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (repo_node_id, path)
) STRICT;

CREATE INDEX IF NOT EXISTS capabilities_id ON capabilities (id);

CREATE TABLE IF NOT EXISTS sync_state (
  source_id TEXT PRIMARY KEY,
  cursors   TEXT NOT NULL DEFAULT '{}',
  etags     TEXT NOT NULL DEFAULT '{}',
  counts    TEXT NOT NULL DEFAULT '{}',
  last_run  TEXT,
  errors    TEXT NOT NULL DEFAULT '[]',
  rate      TEXT NOT NULL DEFAULT '{}'
) STRICT;
