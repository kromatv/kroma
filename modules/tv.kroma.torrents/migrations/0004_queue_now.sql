CREATE TABLE queue_now (
  only INTEGER PRIMARY KEY CHECK (only = 1),
  body TEXT NOT NULL
);
