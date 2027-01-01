-- The public file of soundtracks, as whatever makes it writes it and every server
-- reads it. A change a server cannot read takes the next `user_version`.
PRAGMA user_version = 1;
CREATE TABLE songs (
    id        INTEGER PRIMARY KEY,  -- the AcoustID fingerprint it is known by
    title     TEXT NOT NULL,
    artist    TEXT,
    length_ms INTEGER NOT NULL,
    print     BLOB NOT NULL         -- one Chromaprint item in four, little endian
);
CREATE TABLE film_songs (
    film INTEGER NOT NULL,          -- the digits of its IMDb number
    song INTEGER NOT NULL REFERENCES songs(id),
    PRIMARY KEY (film, song)
) WITHOUT ROWID;
