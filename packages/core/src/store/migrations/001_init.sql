-- 001: catalog metadata. Later migrations add the catalog tables
-- (002 catalog, 003 FTS, 004 aliases, 005 vectors).
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
