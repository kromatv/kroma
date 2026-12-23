-- The relays this service sets up itself. `made_at` is when it did, null for one somebody
-- set up by hand. `lost_at` is when the operator was told that a relay fell silent, null
-- again once it reports. `bps` is what it carried of late, in bits a second.
ALTER TABLE relays ADD COLUMN made_at INTEGER;
ALTER TABLE relays ADD COLUMN lost_at INTEGER;
ALTER TABLE relays ADD COLUMN bps REAL NOT NULL DEFAULT 0;
