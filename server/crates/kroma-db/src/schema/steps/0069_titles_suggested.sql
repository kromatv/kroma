-- The titles a notification suggested to each viewer, so none is suggested to
-- them twice and the next one waits longer while they leave them alone. `at` is
-- in Unix seconds. A viewer's suggestions older than a year are forgotten when
-- the next one is noted.
CREATE TABLE titles_suggested (
    user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id TEXT NOT NULL,
    at       INTEGER NOT NULL,
    PRIMARY KEY (user_id, title_id)
) WITHOUT ROWID;
