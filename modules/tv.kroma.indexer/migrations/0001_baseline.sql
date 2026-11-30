-- Torznab indexers (Jackett / Prowlarr endpoints). `categories` is a comma
-- list; `priority` is a flat score tiebreak in the decision engine.
-- `kind` is 'torznab' (external Jackett/Prowlarr endpoint; url+api_key) or
-- 'builtin' (native Cardigann engine: `definition_id` names the definition,
-- `settings` is a JSON map of the admin-entered per-indexer config incl.
-- credentials, and `url` is the chosen base link).
CREATE TABLE IF NOT EXISTS indexers (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    url           TEXT NOT NULL,
    api_key       TEXT NOT NULL DEFAULT '',
    categories    TEXT NOT NULL DEFAULT '2000,5000',
    enabled       INTEGER NOT NULL DEFAULT 1,
    priority      INTEGER NOT NULL DEFAULT 0,
    kind          TEXT NOT NULL DEFAULT 'torznab',
    definition_id TEXT,
    settings      TEXT NOT NULL DEFAULT '{}',
    last_ok_at    INTEGER,
    last_error    TEXT,
    created_at    INTEGER NOT NULL
);
