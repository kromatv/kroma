CREATE TABLE IF NOT EXISTS client (
    id TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS pending (
    id         TEXT PRIMARY KEY,
    pin_id     INTEGER NOT NULL,
    code       TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    sign_in    TEXT
);
CREATE TABLE IF NOT EXISTS sign_ins (
    id         TEXT PRIMARY KEY,
    token      TEXT NOT NULL,
    account_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS servers (
    sign_in TEXT NOT NULL,
    id      TEXT NOT NULL,
    name    TEXT NOT NULL,
    token   TEXT NOT NULL,
    address TEXT,
    route   TEXT,
    PRIMARY KEY (sign_in, id)
);
CREATE TABLE IF NOT EXISTS readers (
    sign_in TEXT NOT NULL,
    server  TEXT NOT NULL,
    user    TEXT NOT NULL,
    token   TEXT NOT NULL,
    PRIMARY KEY (sign_in, server, user)
);
