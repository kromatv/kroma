-- Download clients (torrent engines). The embedded rqbit engine is seeded
-- as a row (id='embedded', kind='rqbit') at boot when compiled in, so
-- dispatch and the admin UI treat every engine uniformly; url/username/
-- password apply to the external kinds only.
CREATE TABLE IF NOT EXISTS download_clients (
    id         TEXT PRIMARY KEY,
    kind       TEXT NOT NULL,
    name       TEXT NOT NULL,
    url        TEXT NOT NULL DEFAULT '',
    username   TEXT NOT NULL DEFAULT '',
    password   TEXT NOT NULL DEFAULT '',
    enabled    INTEGER NOT NULL DEFAULT 1,
    priority   INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vpn_bandwidth (
    at                  INTEGER NOT NULL,
    step_secs           INTEGER NOT NULL,
    sealed_down_bytes   INTEGER NOT NULL DEFAULT 0,
    sealed_up_bytes     INTEGER NOT NULL DEFAULT 0,
    unsealed_down_bytes INTEGER NOT NULL DEFAULT 0,
    unsealed_up_bytes   INTEGER NOT NULL DEFAULT 0,
    bypass_down_bytes   INTEGER NOT NULL DEFAULT 0,
    bypass_up_bytes     INTEGER NOT NULL DEFAULT 0,
    sealed_secs         INTEGER NOT NULL DEFAULT 0,
    unsealed_secs       INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (step_secs, at)
);
CREATE INDEX IF NOT EXISTS idx_vpn_bandwidth_at ON vpn_bandwidth(at);

CREATE TABLE IF NOT EXISTS deferred_drops (id TEXT PRIMARY KEY);

-- The paths one torrent holds, relative to its save path, as JSON. An
-- external client saves every torrent into one shared folder, so an import
-- that scanned that folder would take the largest video in all of it.
CREATE TABLE IF NOT EXISTS download_contents (
    download_id TEXT PRIMARY KEY,
    paths       TEXT NOT NULL
);
