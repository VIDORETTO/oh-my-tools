-- 005: T2 extraction state (FR-010, FR-014, ADR-004 L2/L3).
-- `t2_oid` is the head commit the T2 capabilities were extracted at; `tree_etag` the ETag of that tree.
-- Each T2 capability keeps the fingerprint of its own blobs in `card` (`$.provenance.filesKey`):
-- a new commit re-extracts only the capabilities whose fingerprint changed.
ALTER TABLE repositories ADD COLUMN t2_oid TEXT;
ALTER TABLE repositories ADD COLUMN tree_etag TEXT;
