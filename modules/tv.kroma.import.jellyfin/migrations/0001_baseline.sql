
CREATE TABLE IF NOT EXISTS installation (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    device TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sign_ins (
    id TEXT PRIMARY KEY,
    address TEXT NOT NULL,
    server_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    token TEXT NOT NULL,
    device TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
