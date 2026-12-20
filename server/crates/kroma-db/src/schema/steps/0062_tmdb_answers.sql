-- The TMDB answers a title page asks for, kept between asks and across
-- restarts so a page is answered from here while a newer one is read behind it.
CREATE TABLE tmdb_answers (
    key     TEXT PRIMARY KEY,
    read_at INTEGER NOT NULL,
    body    TEXT NOT NULL
);
CREATE INDEX tmdb_answers_read_at ON tmdb_answers (read_at);
