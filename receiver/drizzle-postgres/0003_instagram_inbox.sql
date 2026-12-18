CREATE TABLE instagram_incoming (
 seq BIGSERIAL PRIMARY KEY,
 tenant TEXT NOT NULL,
 account TEXT NOT NULL REFERENCES instagram_accounts(account) ON DELETE CASCADE,
 dedupe TEXT NOT NULL,
 ciphertext TEXT NOT NULL,
 UNIQUE(account,dedupe)
);
CREATE INDEX instagram_incoming_ordered ON instagram_incoming(tenant,seq);
