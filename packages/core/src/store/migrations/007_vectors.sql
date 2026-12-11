-- 007: vector index (FR-017, ADR-015). One embedding per capability and model, as a Float32 BLOB
-- searched by exact cosine in JS. `text_sha` is the SHA-256 of the text that was embedded:
-- a capability whose text changed is embedded again on the next `find`.
-- No foreign key: vectors of capabilities that are gone are removed when the index is brought up to date.
CREATE TABLE IF NOT EXISTS vectors (
  repo_node_id TEXT NOT NULL,
  path         TEXT NOT NULL,
  model        TEXT NOT NULL,
  text_sha     TEXT NOT NULL,
  dim          INTEGER NOT NULL,
  data         BLOB NOT NULL,
  PRIMARY KEY (repo_node_id, path, model)
) STRICT;

-- Change marker: `meta.catalog_version` goes up on every write to what the vectors are made of
-- (a capability added, removed, or its name or card changed). `find` keeps, per model, the
-- version its vectors were brought up to date at (`meta.vectors_version:<model>`): when both
-- match it reads no rows, hashes nothing and opens no write transaction.
INSERT INTO meta (key, value) VALUES ('catalog_version', '1') ON CONFLICT (key) DO NOTHING;
-- A (re)created `vectors` table starts with no up-to-date marker.
DELETE FROM meta WHERE key LIKE 'vectors_version:%';

CREATE TRIGGER IF NOT EXISTS capabilities_version_insert AFTER INSERT ON capabilities BEGIN
  UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'catalog_version';
END;

CREATE TRIGGER IF NOT EXISTS capabilities_version_delete AFTER DELETE ON capabilities BEGIN
  UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'catalog_version';
END;

CREATE TRIGGER IF NOT EXISTS capabilities_version_update AFTER UPDATE OF name, card ON capabilities BEGIN
  UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'catalog_version';
END;
