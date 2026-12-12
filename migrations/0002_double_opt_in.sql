-- Double-Opt-In: Einträge zählen erst nach Klick auf den Bestätigungslink.
-- Bestehende Einträge (vor DOI) bleiben unbestätigt (confirmed_at NULL).
ALTER TABLE waitlist ADD COLUMN token_hash TEXT;
ALTER TABLE waitlist ADD COLUMN token_sent_at TEXT;
ALTER TABLE waitlist ADD COLUMN confirmed_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_token_hash ON waitlist (token_hash);
