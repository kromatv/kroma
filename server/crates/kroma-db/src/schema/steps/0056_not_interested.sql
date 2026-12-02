-- The movies and shows a viewer said they are not interested in, so that no
-- recommendation offers them again and what they are counts against the
-- viewer's taste. `at` is Unix seconds.
CREATE TABLE not_interested (
    user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id TEXT NOT NULL,
    at       INTEGER NOT NULL,
    PRIMARY KEY (user_id, title_id)
) WITHOUT ROWID;
CREATE INDEX not_interested_user_at ON not_interested (user_id, at);
