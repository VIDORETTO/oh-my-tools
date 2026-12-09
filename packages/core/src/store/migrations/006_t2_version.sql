-- 006: extractor version of the T2 capabilities of each repository (FD-014).
-- A repository is pending T2 when its `t2_version` differs from the current extractor version,
-- even at the same head commit, so a detector change rebuilds the cards without a new push.
ALTER TABLE repositories ADD COLUMN t2_version INTEGER;
