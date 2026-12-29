-- How the account reads a time of day: `12h`, `24h`, or NULL for the way its
-- language writes one (ACCT-220).
ALTER TABLE users ADD COLUMN time_format TEXT;
