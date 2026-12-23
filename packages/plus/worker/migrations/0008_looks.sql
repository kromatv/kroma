-- What the last looks from outside found at the address of a licence's server:
-- how many in a row met something other than KROMA, and when the last one was.
-- Nothing of what they read is kept.
ALTER TABLE licences ADD COLUMN strange INTEGER NOT NULL DEFAULT 0;
ALTER TABLE licences ADD COLUMN looked_at INTEGER;
