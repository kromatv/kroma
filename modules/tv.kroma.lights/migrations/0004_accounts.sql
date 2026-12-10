ALTER TABLE devices ADD COLUMN account TEXT;

CREATE INDEX IF NOT EXISTS devices_by_account ON devices (account, seen_at);

CREATE TABLE IF NOT EXISTS bridges (
    account TEXT PRIMARY KEY,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    origin TEXT NOT NULL,
    peer_key TEXT NOT NULL,
    app_key TEXT NOT NULL,
    television TEXT,
    paired_at INTEGER NOT NULL
);

INSERT INTO bridges (account, id, name, address, origin, peer_key, app_key, television, paired_at)
SELECT '', id, name, address, origin, peer_key, app_key, television, paired_at FROM bridge;

DROP TABLE bridge;

ALTER TABLE rules ADD COLUMN account TEXT NOT NULL DEFAULT '';

DROP INDEX IF EXISTS rules_by_room;

CREATE INDEX IF NOT EXISTS rules_by_room ON rules (account, room, event);

CREATE TABLE IF NOT EXISTS destinations (
    account TEXT PRIMARY KEY,
    home_assistant_url TEXT,
    webhook_url TEXT,
    mqtt_broker TEXT,
    mqtt_user TEXT,
    mqtt_password TEXT,
    mqtt_topic TEXT,
    send_title INTEGER NOT NULL DEFAULT 0,
    server_network INTEGER NOT NULL DEFAULT 0
);
