ALTER TABLE licences ADD COLUMN subscription TEXT;
ALTER TABLE licences ADD COLUMN customer TEXT;
ALTER TABLE licences ADD COLUMN renews INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX licences_subscription ON licences(subscription);
