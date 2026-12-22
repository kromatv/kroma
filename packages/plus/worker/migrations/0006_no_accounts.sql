-- A plan is what a relay measures itself, so no server says how many accounts it has.
ALTER TABLE licences DROP COLUMN accounts;
ALTER TABLE licences DROP COLUMN over_since;
