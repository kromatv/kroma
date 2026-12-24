CREATE TABLE IF NOT EXISTS seen (
    id INTEGER PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    seen_at TEXT NOT NULL DEFAULT (strftime('%FT%TZ', 'now')),
    note TEXT NOT NULL DEFAULT ''
);
