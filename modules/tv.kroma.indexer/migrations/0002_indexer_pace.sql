CREATE TABLE IF NOT EXISTS indexer_pace (
    id              TEXT PRIMARY KEY,
    next_allowed_at INTEGER NOT NULL
);
