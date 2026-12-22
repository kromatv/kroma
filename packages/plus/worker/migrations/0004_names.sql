-- `account` is the ACME account a server asks its certificate from. `shown` is
-- what the zone says of the server's name, null when it says nothing. `asks`
-- is how often the server asked on `day`.
CREATE TABLE names (
    server   TEXT PRIMARY KEY,
    account  TEXT NOT NULL,
    shown    TEXT,
    asked_at INTEGER NOT NULL,
    day      TEXT NOT NULL,
    asks     INTEGER NOT NULL
) WITHOUT ROWID;
