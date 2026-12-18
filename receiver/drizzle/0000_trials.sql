CREATE TABLE trials (
 id TEXT PRIMARY KEY,
 tenant TEXT UNIQUE NOT NULL,
 source TEXT NOT NULL,
 destination TEXT NOT NULL,
 encrypted TEXT NOT NULL,
 expires INTEGER NOT NULL,
 verified INTEGER,
 received INTEGER,
 matched TEXT,
 fingerprint TEXT
);
