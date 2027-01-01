-- The songs heard in each file, as a JSON array of `{title, artist, startMs,
-- endMs}`, for the player's view of what is on screen. No row means the file was
-- not listened to; an empty array, that no song of its soundtrack was heard.
CREATE TABLE file_songs (
    file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    songs   TEXT NOT NULL
);
