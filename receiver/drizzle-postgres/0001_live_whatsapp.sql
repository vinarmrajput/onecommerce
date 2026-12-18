CREATE TABLE wa_routes (
 id TEXT PRIMARY KEY,
 tenant TEXT UNIQUE NOT NULL,
 destination TEXT UNIQUE NOT NULL,
 business TEXT NOT NULL,
 encrypted TEXT NOT NULL,
 verified BIGINT,
 received BIGINT
);
CREATE TABLE wa_incoming (
 seq BIGSERIAL PRIMARY KEY,
 route TEXT NOT NULL REFERENCES wa_routes(id) ON DELETE CASCADE,
 dedupe TEXT NOT NULL,
 ciphertext TEXT NOT NULL,
 UNIQUE(route,dedupe)
);
CREATE INDEX wa_ordered ON wa_incoming(route,seq);
