CREATE TABLE instagram_oauth_attempts (
 state TEXT PRIMARY KEY,
 tenant TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX instagram_attempt_expiry ON instagram_oauth_attempts(expires);

CREATE TABLE instagram_grants (
 id TEXT PRIMARY KEY,
 tenant TEXT NOT NULL,
 encrypted TEXT NOT NULL,
 created INTEGER NOT NULL
);

CREATE TABLE instagram_accounts (
 account TEXT PRIMARY KEY,
 tenant TEXT NOT NULL,
 grant_id TEXT NOT NULL REFERENCES instagram_grants(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 username TEXT NOT NULL,
 profile_picture_url TEXT,
 connected INTEGER NOT NULL
);
CREATE INDEX instagram_accounts_tenant ON instagram_accounts(tenant,connected DESC);
