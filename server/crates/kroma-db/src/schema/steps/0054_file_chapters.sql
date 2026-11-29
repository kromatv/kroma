-- The chapters the last probe read in each file, as a JSON array of
-- `{startMs, endMs, title}`, for the player's progress bar. No row means the
-- file was probed before chapters were kept.
CREATE TABLE file_chapters (
    file_id  TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    chapters TEXT NOT NULL
);
