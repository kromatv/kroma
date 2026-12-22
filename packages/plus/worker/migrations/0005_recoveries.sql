-- A link that makes a new key for a licence, asked for by email: the hash of what
-- the link holds, and nothing about who asked.
CREATE TABLE recoveries (
    hash    TEXT PRIMARY KEY,
    licence TEXT NOT NULL REFERENCES licences(id) ON DELETE CASCADE,
    at      INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX recoveries_licence ON recoveries(licence, at);
CREATE INDEX licences_customer ON licences(customer);
