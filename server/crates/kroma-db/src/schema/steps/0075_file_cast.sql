-- When each member of the cast is on screen in each file, as a JSON array of `{name,
-- tmdbId, seen}`, `seen` an array of `{startMs, endMs}`. No row means nobody looked at
-- the file's pictures; an empty array, that none of its cast was recognised.
CREATE TABLE file_cast (
    file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    people  TEXT NOT NULL
);
