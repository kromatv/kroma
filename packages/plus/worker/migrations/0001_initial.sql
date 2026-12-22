-- `paid_until` is null for a licence that never ends. `server` is the public
-- key of the one server the licence is for, null while nobody uses it.
-- `key_asked` is when that server last asked for a new key, so the same request
-- sent twice gives one key.
CREATE TABLE licences (
    id          TEXT PRIMARY KEY,
    key_hash    TEXT NOT NULL UNIQUE,
    plan        TEXT NOT NULL,
    paid_until  INTEGER,
    server      TEXT UNIQUE,
    accounts    INTEGER,
    over_since  INTEGER,
    hold        TEXT CHECK (hold IN ('slowed', 'blocked')),
    hold_bps    INTEGER,
    hold_reason TEXT,
    note        TEXT,
    created_at  INTEGER NOT NULL,
    key_asked   INTEGER
);

-- Bytes and nothing else: no address, no host name, no time of day.
CREATE TABLE traffic (
    licence TEXT NOT NULL REFERENCES licences(id) ON DELETE CASCADE,
    day     TEXT NOT NULL,
    bytes   INTEGER NOT NULL,
    PRIMARY KEY (licence, day)
) WITHOUT ROWID;

CREATE INDEX traffic_day ON traffic(day);

-- The reports already counted, so one a relay sends again is not counted twice.
CREATE TABLE batches (
    relay TEXT NOT NULL,
    batch TEXT NOT NULL,
    at    INTEGER NOT NULL,
    PRIMARY KEY (relay, batch)
) WITHOUT ROWID;

CREATE INDEX batches_at ON batches(at);

CREATE TABLE moves (
    licence TEXT NOT NULL REFERENCES licences(id) ON DELETE CASCADE,
    at      INTEGER NOT NULL
);

CREATE INDEX moves_licence ON moves(licence, at);
