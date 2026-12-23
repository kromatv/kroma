-- What the owner of a licence chose for their server to be reached by: the
-- first label of its host, null for the one its key gives it.
ALTER TABLE licences ADD COLUMN name TEXT;
CREATE UNIQUE INDEX licences_name ON licences(name);

-- The names a licence had, which no other may take until a year after `at`.
CREATE TABLE kept_names (
    name    TEXT PRIMARY KEY,
    licence TEXT NOT NULL,
    at      INTEGER NOT NULL
) WITHOUT ROWID;

-- What was changed about the licence: the server it is for, or its name.
ALTER TABLE moves ADD COLUMN what TEXT NOT NULL DEFAULT 'server';

-- A host has one row, whichever server has it now, and a server one for each
-- host it asked for. `name` is null for the host its key gives it. No name was
-- published before this, so there is none to carry over.
DROP TABLE names;
CREATE TABLE names (
    host     TEXT PRIMARY KEY,
    server   TEXT NOT NULL,
    name     TEXT,
    account  TEXT NOT NULL,
    shown    TEXT,
    asked_at INTEGER NOT NULL,
    day      TEXT NOT NULL,
    asks     INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX names_server ON names(server);
