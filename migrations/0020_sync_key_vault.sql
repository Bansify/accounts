-- Migration 20: move the 6-digit Encryption Sync PIN vault to Accounts D1
-- so every Bansify app shares one account-level encrypted key envelope.
--
-- Idempotent: safe to run multiple times. Zero PRAGMA statements.

CREATE TABLE IF NOT EXISTS sync_key_vault (
  user_id            TEXT PRIMARY KEY,
  wrapped_key        TEXT NOT NULL,
  salt               TEXT NOT NULL,
  iv                 TEXT NOT NULL,
  verifier_hash      TEXT NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1,
  kdf_algo           TEXT NOT NULL DEFAULT 'pbkdf2-sha256',
  kdf_iterations     INTEGER NOT NULL DEFAULT 210000,
  verifier_version   INTEGER NOT NULL DEFAULT 1,
  failed_attempts    INTEGER NOT NULL DEFAULT 0,
  max_attempts       INTEGER NOT NULL DEFAULT 10,
  locked_until       INTEGER NOT NULL DEFAULT 0,
  permanently_locked INTEGER NOT NULL DEFAULT 0,
  updated_at         INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_key_audit_log (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  action     TEXT NOT NULL CHECK (action IN ('create', 'unlock_ok', 'unlock_fail', 'change_ok', 'change_fail', 'reset', 'wipe_vault')),
  ip_hash    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_key_audit_user ON sync_key_audit_log (user_id, created_at DESC);

INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('20_sync_key_vault');
