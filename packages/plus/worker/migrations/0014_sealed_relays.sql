-- 1 once the relay seals what it says to a server. A server told so never speaks
-- to it in the open again, so it is set after the program of the relay is updated,
-- never before.
ALTER TABLE relays ADD COLUMN sealed INTEGER NOT NULL DEFAULT 0;
