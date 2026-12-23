-- The relays. Servers connect to `address` and visitors reach `ip`. `opened_at`
-- is when a relay first reported and `heard_at` when it last did: one that never
-- has is not used yet. `leaving_at` is when it stopped being used. `room_tb` is
-- how many terabytes a month the plans sold for it may add up to.
CREATE TABLE relays (
    name       TEXT PRIMARY KEY,
    address    TEXT NOT NULL,
    ip         TEXT NOT NULL,
    key        TEXT NOT NULL,
    room_tb    REAL NOT NULL,
    opened_at  INTEGER,
    heard_at   INTEGER,
    leaving_at INTEGER
) WITHOUT ROWID;

-- The first one, which was a setting of the Worker before.
INSERT INTO relays (name, address, ip, key, room_tb, opened_at, heard_at) VALUES
    ('vps', '187.77.91.55:443', '187.77.91.55', 'STzCOUytNmBvD_Emx3AdXv7wM241EDUPxMt59bRhwZs', 10, 0, 0);

-- When the server of a licence was last told where the relays are. Its name does
-- not lead to one that opened since, which it has no connection to yet.
ALTER TABLE licences ADD COLUMN told_at INTEGER NOT NULL DEFAULT 0;
