-- Who asked for a title's smaller download while its picture is not made yet.
-- `at` is Unix milliseconds. The rows go once the asker is told it is ready, or
-- the server finds that it cannot make it.
CREATE TABLE small_downloads (
    item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    at      INTEGER NOT NULL,
    PRIMARY KEY (item_id, user_id)
) WITHOUT ROWID;
CREATE INDEX small_downloads_at ON small_downloads (at);
