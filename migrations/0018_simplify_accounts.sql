-- Migration 18: Simplify Accounts schema and drop removed auth subsystems.
-- 1. Add direct columns to users, profiles, and user_sessions.
ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN google_email TEXT;
ALTER TABLE users ADD COLUMN created_passwordless INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN password_changed_at TEXT;

ALTER TABLE profiles ADD COLUMN recovery_email_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN recovery_token_jti TEXT;

ALTER TABLE user_sessions ADD COLUMN refresh_token_hash TEXT;
ALTER TABLE user_sessions ADD COLUMN prev_token_hash TEXT;
ALTER TABLE user_sessions ADD COLUMN prev_grace_until TEXT;
ALTER TABLE user_sessions ADD COLUMN expires_at TEXT;

CREATE TABLE IF NOT EXISTS used_nonces (
  jti        TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_used_nonces_expiry ON used_nonces (expires_at);
CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_sessions_refresh ON user_sessions (refresh_token_hash) WHERE refresh_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_sessions_prev ON user_sessions (prev_token_hash) WHERE prev_token_hash IS NOT NULL;

-- 2. Backfill existing Google link (max 1 per user), passwordless origin, password change timestamp,
--    verified recovery flag, and active refresh token hashes onto consolidated columns.
UPDATE users
SET
  google_sub = (
    SELECT m.subject FROM auth_google_methods m
    WHERE m.user_id = users.id AND m.issuer = 'https://accounts.google.com'
    ORDER BY m.created_at, m.id LIMIT 1
  ),
  google_email = (
    SELECT m.provider_email FROM auth_google_methods m
    WHERE m.user_id = users.id AND m.issuer = 'https://accounts.google.com'
    ORDER BY m.created_at, m.id LIMIT 1
  )
WHERE EXISTS (
  SELECT 1 FROM auth_google_methods m
  WHERE m.user_id = users.id AND m.issuer = 'https://accounts.google.com'
);

UPDATE users
SET created_passwordless = 1
WHERE id IN (
  SELECT user_id FROM auth_google_account_origins WHERE created_passwordless = 1
);

UPDATE users
SET password_changed_at = (
  SELECT a.created_at FROM account_activity a
  WHERE a.user_id = users.id AND a.type IN ('password_change', 'password_reset')
  ORDER BY a.created_at DESC LIMIT 1
)
WHERE EXISTS (
  SELECT 1 FROM account_activity a
  WHERE a.user_id = users.id AND a.type IN ('password_change', 'password_reset')
);

UPDATE profiles
SET recovery_email_verified = 1
WHERE EXISTS (
  SELECT 1 FROM verified_recovery_emails v
  WHERE v.user_id = profiles.id AND lower(v.email) = lower(profiles.recovery_email)
);

UPDATE user_sessions
SET
  refresh_token_hash = (
    SELECT r.token_hash FROM auth_refresh_tokens r
    WHERE r.session_id = user_sessions.id AND r.revoked = 0
    ORDER BY r.created_at DESC LIMIT 1
  ),
  expires_at = (
    SELECT r.expires_at FROM auth_refresh_tokens r
    WHERE r.session_id = user_sessions.id AND r.revoked = 0
    ORDER BY r.created_at DESC LIMIT 1
  )
WHERE EXISTS (
  SELECT 1 FROM auth_refresh_tokens r
  WHERE r.session_id = user_sessions.id AND r.revoked = 0
);

-- 3. Purge expired/dead token rows prior to dropping legacy tables.
DELETE FROM user_sessions WHERE expires_at IS NOT NULL AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
DELETE FROM oauth_auth_codes WHERE used = 1 OR expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
DELETE FROM oauth_refresh_tokens WHERE revoked = 1 OR expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
DELETE FROM oauth_credential_bindings WHERE expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now');
DELETE FROM password_reset_tokens WHERE used = 1 OR expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now');

-- 4. Drop obsolete tables (dependents before parents).
DROP TABLE IF EXISTS auth_passkey_challenges;
DROP TABLE IF EXISTS auth_passkeys;
DROP TABLE IF EXISTS auth_mfa_attempts;
DROP TABLE IF EXISTS auth_mfa_challenges;
DROP TABLE IF EXISTS auth_mfa_recovery_codes;
DROP TABLE IF EXISTS auth_mfa_sessions;
DROP TABLE IF EXISTS auth_mfa_factors;
DROP TABLE IF EXISTS auth_rate_limits;
DROP TABLE IF EXISTS auth_google_flow_guards;
DROP TABLE IF EXISTS auth_google_flows;
DROP TABLE IF EXISTS auth_google_ticket_guards;
DROP TABLE IF EXISTS auth_google_tickets;
DROP TABLE IF EXISTS auth_google_method_guards;
DROP TABLE IF EXISTS auth_google_methods;
DROP TABLE IF EXISTS auth_google_account_origins;
DROP TABLE IF EXISTS auth_external_account_links;
DROP TABLE IF EXISTS auth_external_identities;
DROP TABLE IF EXISTS recovery_email_changes;
DROP TABLE IF EXISTS verified_recovery_emails;
DROP TABLE IF EXISTS auth_refresh_tokens;

UPDATE profiles SET two_factor_enabled = 0 WHERE two_factor_enabled <> 0;

INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('18_simplify_accounts');
INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('core_v1_bootstrapped');
