-- Whoever holds one of these signs in to the operator's page. The key is public.
CREATE TABLE passkeys (
    id         TEXT PRIMARY KEY,
    public_key TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

-- The links that let one passkey in, once, each kept as a hash.
CREATE TABLE invitations (
    hash       TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
);
