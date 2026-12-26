-- The ranking the server learnt from what its viewers chose, one row or none.
-- `learnt_at` is Unix seconds. A row whose model this version cannot read is
-- passed over, and the next lesson writes it again.
CREATE TABLE learnt_ranking (
    id        INTEGER PRIMARY KEY CHECK (id = 1),
    model     TEXT NOT NULL,
    learnt_at INTEGER NOT NULL
);
