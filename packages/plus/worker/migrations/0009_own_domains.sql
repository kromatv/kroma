-- A domain of its own that the owner of a licence points at the host of their
-- server, null for none.
ALTER TABLE licences ADD COLUMN domain TEXT;
CREATE UNIQUE INDEX licences_domain ON licences(domain);
