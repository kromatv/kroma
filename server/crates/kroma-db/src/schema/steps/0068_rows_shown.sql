-- The rows of the first home, films page and series page each viewer was
-- served on a day, in their order, so the order of the rows can be judged by
-- what was then played. `page` is `home`, `movies` or `shows`, `titles` a JSON
-- list of the ids at the head of the row. A viewer's rows older than 120 days
-- are forgotten when the next ones are noted.
CREATE TABLE rows_shown (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day     INTEGER NOT NULL,
    page    TEXT NOT NULL,
    slot    INTEGER NOT NULL,
    section TEXT NOT NULL,
    titles  TEXT NOT NULL,
    PRIMARY KEY (user_id, day, page, slot)
) WITHOUT ROWID;
