CREATE TABLE IF NOT EXISTS unlocked (
    sign_in TEXT NOT NULL,
    server  TEXT NOT NULL,
    user    TEXT NOT NULL,
    token   TEXT NOT NULL,
    PRIMARY KEY (sign_in, server, user)
);
