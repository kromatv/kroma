-- What a viewer said of a movie or a show by hand: -1 not for me, 1 like,
-- 2 love. One reaction per title replaces the last. `at` is Unix seconds.
-- The titles they were not interested in carry over as not for me.
CREATE TABLE reactions (
    user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id TEXT NOT NULL,
    score    INTEGER NOT NULL CHECK (score IN (-1, 1, 2)),
    at       INTEGER NOT NULL,
    PRIMARY KEY (user_id, title_id)
) WITHOUT ROWID;
CREATE INDEX reactions_user_at ON reactions (user_id, at);
INSERT INTO reactions (user_id, title_id, score, at)
    SELECT user_id, title_id, -1, at FROM not_interested;
DROP TABLE not_interested;
