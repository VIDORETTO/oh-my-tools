-- 003: lexical index (FR-016; plan, "Ranking").
-- FTS5 external to the content: `capability_search` derives the indexed fields from
-- each card, and triggers keep `fts_capabilities` in step with `capabilities`.
-- Fields and bm25 weights: name 10, summary 5, topics 3, readme 1.
-- `unicode61 remove_diacritics 2` makes "extracao" match "extração", case-insensitively.
CREATE VIEW IF NOT EXISTS capability_search AS
SELECT
  c.rowid AS rid,
  c.name AS name,
  coalesce(json_extract(c.card, '$.summary'), json_extract(c.card, '$.description'), json_extract(c.card, '$.readme.firstParagraph'), '') AS summary,
  -- Arrays are indexed as their JSON text: the tokenizer drops the brackets and quotes.
  -- (json_each is not available inside a view read by FTS5.) Section keys are removed
  -- so "title" and "text" are not indexed as words.
  coalesce(json_extract(c.card, '$.topics'), '') AS topics,
  trim(
    coalesce(json_extract(c.card, '$.readme.title'), '') || ' ' ||
    coalesce(json_extract(c.card, '$.readme.firstParagraph'), '') || ' ' ||
    replace(replace(coalesce(json_extract(c.card, '$.readme.sections'), ''), '"title":', ' '), '"text":', ' ')
  ) AS readme
FROM capabilities AS c;

CREATE VIRTUAL TABLE IF NOT EXISTS fts_capabilities USING fts5(
  name, summary, topics, readme,
  content = 'capability_search',
  content_rowid = 'rid',
  tokenize = 'unicode61 remove_diacritics 2'
);

-- BEFORE triggers read the old values from the view while the row still exists.
CREATE TRIGGER IF NOT EXISTS capabilities_fts_insert AFTER INSERT ON capabilities BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme)
    SELECT rid, name, summary, topics, readme FROM capability_search WHERE rid = new.rowid;
END;

CREATE TRIGGER IF NOT EXISTS capabilities_fts_delete BEFORE DELETE ON capabilities BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme)
    SELECT 'delete', rid, name, summary, topics, readme FROM capability_search WHERE rid = old.rowid;
END;

CREATE TRIGGER IF NOT EXISTS capabilities_fts_update_old BEFORE UPDATE OF name, card ON capabilities BEGIN
  INSERT INTO fts_capabilities (fts_capabilities, rowid, name, summary, topics, readme)
    SELECT 'delete', rid, name, summary, topics, readme FROM capability_search WHERE rid = old.rowid;
END;

CREATE TRIGGER IF NOT EXISTS capabilities_fts_update_new AFTER UPDATE OF name, card ON capabilities BEGIN
  INSERT INTO fts_capabilities (rowid, name, summary, topics, readme)
    SELECT rid, name, summary, topics, readme FROM capability_search WHERE rid = new.rowid;
END;

-- Index the capabilities already in a catalog created at schema version 2.
INSERT INTO fts_capabilities (fts_capabilities) VALUES ('rebuild');
