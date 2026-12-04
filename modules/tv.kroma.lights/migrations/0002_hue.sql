CREATE TABLE IF NOT EXISTS bridge (
    slot INTEGER PRIMARY KEY CHECK (slot = 1),
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    origin TEXT NOT NULL,
    peer_key TEXT NOT NULL,
    app_key TEXT NOT NULL,
    paired_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT NOT NULL,
    event TEXT NOT NULL,
    light TEXT NOT NULL,
    light_name TEXT NOT NULL,
    scene TEXT,
    scene_name TEXT,
    brightness INTEGER,
    seconds INTEGER NOT NULL,
    CHECK ((scene IS NULL) <> (brightness IS NULL))
);

CREATE INDEX IF NOT EXISTS rules_by_room ON rules (room, event);
