-- One row per version this database was brought to. `readable_from` is the oldest
-- version whose build still reads it, so an older build knows whether it may open
-- a database a newer one upgraded. `at` is in Unix seconds.
CREATE TABLE schema_history (
    version       INTEGER PRIMARY KEY,
    readable_from INTEGER NOT NULL,
    at            INTEGER NOT NULL
);
