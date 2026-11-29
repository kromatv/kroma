-- The titles at the head of each viewer's For You row, one row a title a day,
-- so the ranking can tell what it showed from what was then played. A viewer's
-- rows older than 120 days are forgotten when the next ones are noted.
CREATE TABLE for_you_shown (
    user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id TEXT NOT NULL,
    day      INTEGER NOT NULL,
    PRIMARY KEY (user_id, day, title_id)
) WITHOUT ROWID;
CREATE INDEX for_you_shown_day ON for_you_shown (day);
