CREATE TABLE IF NOT EXISTS rules (
    library TEXT PRIMARY KEY,
    days    INTEGER NOT NULL,
    paused  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS keeps (
    key     TEXT PRIMARY KEY,
    kind    TEXT NOT NULL,
    title   TEXT NOT NULL,
    season  INTEGER,
    episode INTEGER,
    kept_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS removals (
    id           INTEGER PRIMARY KEY,
    item         TEXT NOT NULL,
    title        TEXT NOT NULL,
    days         INTEGER NOT NULL,
    size         INTEGER NOT NULL DEFAULT 0,
    confirmed_by TEXT NOT NULL,
    asked_at     INTEGER NOT NULL,
    settled_at   INTEGER,
    state        TEXT NOT NULL DEFAULT 'queued',
    reason       TEXT,
    monitoring   TEXT
);

CREATE INDEX IF NOT EXISTS idx_removals_state ON removals(state, id);

CREATE TABLE IF NOT EXISTS removed_files (
    removal INTEGER NOT NULL REFERENCES removals(id) ON DELETE CASCADE,
    home    TEXT NOT NULL,
    bin     TEXT NOT NULL,
    PRIMARY KEY (removal, home)
);
