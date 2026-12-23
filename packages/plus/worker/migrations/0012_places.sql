-- Where on earth a relay is, one of the places in fleet/places.ts.
ALTER TABLE relays ADD COLUMN place TEXT NOT NULL DEFAULT 'de';

-- The place the owner of a licence chose for its relays, null for the nearest to their server.
-- `led_to` is the one its server was last told of, which its name leads to.
ALTER TABLE licences ADD COLUMN place TEXT;
ALTER TABLE licences ADD COLUMN led_to TEXT NOT NULL DEFAULT 'de';
