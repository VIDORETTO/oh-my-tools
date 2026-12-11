-- 008: intent notes and feedback events (FR-010, FR-011; plan, "Data").
-- Expand-only: two new tables, and the derived lexical index (view + FTS5 + its triggers) is rebuilt
-- with a fifth field, `notes`. No existing table loses a column or a row. Without notes the field is
-- empty, so every F1 query ranks as before.
--
-- A note belongs to (`repo_node_id`, `path`), not to the public id, so it survives renames. No foreign
-- key: a capability that is deleted and extracted again keeps its notes.
CREATE TABLE IF NOT EXISTS notes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  repo_node_id TEXT NOT NULL,
  path         TEXT NOT NULL,
  text         TEXT NOT NULL,
  -- JSON array; `suspicious` when the sanitizer found an injection pattern (FR-019).
  flags        TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS notes_capability ON notes (repo_node_id, path);

CREATE TABLE IF NOT EXISTS events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  type         TEXT NOT NULL CHECK (type IN ('suggested', 'accepted', 'rejected')),
  repo_node_id TEXT NOT NULL,
  path         TEXT NOT NULL,
  project      TEXT,
  harness      TEXT,
  reason       TEXT,
  flags        TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS events_project ON events (project, created_at);
CREATE INDEX IF NOT EXISTS events_capability ON events (repo_node_id, path, created_at);

-- Rebuild the lexical index with the `notes` field (derived data: recreated from `capabilities` + `notes`).
DROP TRIGGER IF EXISTS capabilities_fts_insert;
DROP TRIGGER IF EXISTS capabilities_fts_delete;
DROP TRIGGER IF EXISTS capabilities_fts_update_old;
DROP TRIGGER IF EXISTS capabilities_fts_update_new;
DROP TABLE IF EXISTS fts_capabilities;
DROP VIEW IF EXISTS capability_search;

CREATE VIEW capability_search AS
SELECT
  c.rowid AS rid,
  c.name AS name,
  coalesce(json_extract(c.card, '$.summary'), json_extract(c.card, '$.description'), json_extract(c.card, '$.readme.firstParagraph'), '') AS summary,
  coalesce(json_extract(c.card, '$.topics'), '') AS topics,
  trim(
    coalesce(json_extract(c.card, '$.readme.title'), '') || ' ' ||
    coalesce(json_extract(c.card, '$.readme.firstParagraph'), '') || ' ' ||
    replace(replace(coalesce(json_extract(c.card, '$.readme.sections'), ''), '"title":', ' '), '"text":', ' ')
  ) AS readme,
  -- The user's intent notes for this capability, oldest first.
  coalesce((SELECT group_concat(text, char(10)) FROM (SELECT n.text FROM notes AS n WHERE n.repo_node_id = c.repo_node_id AND n.path = c.path ORDER BY n.id)), '') AS notes
FROM capabilities AS c;

CREATE VIRTUAL TABLE fts_capabilities USING fts5(
  name, summary, topics, readme, notes,
  content = 'capability_search',
  content_rowid = 'rid',
  tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER capabilities_fts_insert AFTER INSERT ON capabilities BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme, notes)
    SELECT rid, name, summary, topics, readme, notes FROM capability_search WHERE rid = new.rowid;
END;

CREATE TRIGGER capabilities_fts_delete BEFORE DELETE ON capabilities BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme, notes)
    SELECT 'delete', rid, name, summary, topics, readme, notes FROM capability_search WHERE rid = old.rowid;
END;

CREATE TRIGGER capabilities_fts_update_old BEFORE UPDATE OF name, card ON capabilities BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme, notes)
    SELECT 'delete', rid, name, summary, topics, readme, notes FROM capability_search WHERE rid = old.rowid;
END;

CREATE TRIGGER capabilities_fts_update_new AFTER UPDATE OF name, card ON capabilities BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme, notes)
    SELECT rid, name, summary, topics, readme, notes FROM capability_search WHERE rid = new.rowid;
END;

-- A note changes the indexed text of its capability: take the old entry out before, put the new one in after.
CREATE TRIGGER notes_fts_insert_old BEFORE INSERT ON notes BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme, notes)
    SELECT 'delete', rid, name, summary, topics, readme, notes FROM capability_search AS s
     WHERE s.rid = (SELECT rowid FROM capabilities WHERE repo_node_id = new.repo_node_id AND path = new.path);
END;
CREATE TRIGGER notes_fts_insert_new AFTER INSERT ON notes BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme, notes)
    SELECT rid, name, summary, topics, readme, notes FROM capability_search AS s
     WHERE s.rid = (SELECT rowid FROM capabilities WHERE repo_node_id = new.repo_node_id AND path = new.path);
  UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'catalog_version';
END;

CREATE TRIGGER notes_fts_update_old BEFORE UPDATE ON notes BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme, notes)
    SELECT 'delete', rid, name, summary, topics, readme, notes FROM capability_search AS s
     WHERE s.rid = (SELECT rowid FROM capabilities WHERE repo_node_id = old.repo_node_id AND path = old.path);
END;
CREATE TRIGGER notes_fts_update_new AFTER UPDATE ON notes BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme, notes)
    SELECT rid, name, summary, topics, readme, notes FROM capability_search AS s
     WHERE s.rid = (SELECT rowid FROM capabilities WHERE repo_node_id = new.repo_node_id AND path = new.path);
  UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'catalog_version';
END;

CREATE TRIGGER notes_fts_delete BEFORE DELETE ON notes BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme, notes)
    SELECT 'delete', rid, name, summary, topics, readme, notes FROM capability_search AS s
     WHERE s.rid = (SELECT rowid FROM capabilities WHERE repo_node_id = old.repo_node_id AND path = old.path);
END;
CREATE TRIGGER notes_fts_delete_after AFTER DELETE ON notes BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme, notes)
    SELECT rid, name, summary, topics, readme, notes FROM capability_search AS s
     WHERE s.rid = (SELECT rowid FROM capabilities WHERE repo_node_id = old.repo_node_id AND path = old.path);
  UPDATE meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'catalog_version';
END;

-- Index the capabilities already in the catalog (and their notes, if any).
INSERT INTO fts_capabilities (fts_capabilities) VALUES ('rebuild');
