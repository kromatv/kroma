-- How long the server of a licence waits for each place to answer, in milliseconds by place, as
-- it measured it. A JSON object, null until it did.
ALTER TABLE licences ADD COLUMN times TEXT;
