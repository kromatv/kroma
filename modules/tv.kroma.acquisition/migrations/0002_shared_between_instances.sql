CREATE TABLE IF NOT EXISTS search_results (
    key         TEXT PRIMARY KEY,
    releases    TEXT NOT NULL,
    searched_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS run_leases (
    name       TEXT PRIMARY KEY,
    holder     TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);
