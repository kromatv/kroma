-- How long the server of a licence waits for each place to answer, in milliseconds by place, as
-- it measured it. A JSON object, null until it did.
ALTER TABLE licences ADD COLUMN times TEXT;

-- The place its relays were in before `led_to`, and when they left it.
ALTER TABLE licences ADD COLUMN came_from TEXT;
ALTER TABLE licences ADD COLUMN moved_at INTEGER NOT NULL DEFAULT 0;
