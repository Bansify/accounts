-- =============================================================================
-- GOTHWAD ACCOUNTS — FILE 01: CLOUDFLARE D1 CORE SCHEMA (100% NATIVE, ZERO SUPABASE)
-- =============================================================================
-- File: sql/01_core_schema.sql
-- Engine: Cloudflare D1 (SQLite)
--
-- OVERVIEW:
--   Core identity database for Bansify Accounts — native password credentials (`users`),
--   user profile metadata (`profiles`), active signed-in devices (`user_sessions`),
--   refresh & password-reset token vaults, and OAuth 2.0 provider tables (`ecosystem_apps`,
--   `app_authorizations`, `oauth_auth_codes`, `oauth_refresh_tokens`).
--
-- AUTO-BOOTSTRAP + MANUAL CONSOLE SUPPORT:
--   1. The Worker automatically runs `ensureSchema()` on startup so even a brand-new
--      empty D1 database initializes automatically with zero downtime.
--   2. Every statement in this file is 100% IDEMPOTENT (`IF NOT EXISTS`), making both
--      first-time runs and repeated console re-runs completely safe.
--
-- ARCHITECTURE INVARIANTS:
--   * Rule #1 (Domain-agnostic): Zero hardcoded domain strings anywhere in SQL.
--   * Rule #2 (100% Pure Username DB): Neither `users` nor `profiles` stores an
--     `email` column. Primary email is always computed at runtime as
--     `username || '@' || APP_DOMAIN` inside the Worker layer.
--   * Security: Passwords (`PBKDF2-HMAC-SHA256`), refresh tokens (`SHA-256`),
--     and password-reset tokens (`SHA-256`) are stored strictly hashed.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. USERS — Core Identity Vault
-- -----------------------------------------------------------------------------
-- Stores only UUID, lowercase username, and PBKDF2-SHA256 password hash.
-- Zero email columns!

CREATE TABLE IF NOT EXISTS auth_schema_versions (version TEXT PRIMARY KEY);

CREATE TABLE IF NOT EXISTS used_nonces (
  jti        TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_used_nonces_expiry ON used_nonces (expires_at);

CREATE TABLE IF NOT EXISTS users (
  id                   TEXT PRIMARY KEY,
  username             TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash        TEXT NOT NULL,
  google_sub           TEXT,
  google_email         TEXT,
  created_passwordless INTEGER NOT NULL DEFAULT 0,
  password_changed_at  TEXT,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT username_length CHECK (length(username) BETWEEN 3 AND 24),
  CONSTRAINT username_lowercase CHECK (username = lower(username))
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 2. PROFILES — Personal Info & Storage Quota
-- -----------------------------------------------------------------------------
-- Rule #2: Stores only `username`. `recovery_email` is strictly an optional external
-- recovery address for password resets (never the user's primary Gothwad email).

CREATE TABLE IF NOT EXISTS profiles (
  id                      TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  username                TEXT NOT NULL UNIQUE COLLATE NOCASE,
  first_name              TEXT NOT NULL DEFAULT '',
  last_name               TEXT NOT NULL DEFAULT '',
  recovery_email          TEXT,
  recovery_email_verified INTEGER NOT NULL DEFAULT 0,
  recovery_token_jti      TEXT,
  phone_number            TEXT,
  avatar_url              TEXT,
  date_of_birth           TEXT,                          -- 'YYYY-MM-DD' or NULL
  gender                  TEXT,                          -- 'Male' | 'Female' | 'Other' | 'Rather not say' | NULL
  two_factor_enabled      INTEGER NOT NULL DEFAULT 0,    -- 0 = false, 1 = true
  storage_used_bytes      INTEGER NOT NULL DEFAULT 0,
  storage_limit_bytes     INTEGER NOT NULL DEFAULT 16106127360, -- 15 GB default quota
  created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT gender_values CHECK (
    gender IS NULL OR gender IN ('Male', 'Female', 'Other', 'Rather not say')
  )
);

CREATE INDEX IF NOT EXISTS idx_profiles_phone ON profiles (phone_number) WHERE phone_number IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 3. USER_SESSIONS — Active Logged-In Devices & Consolidated Refresh Rotation
-- -----------------------------------------------------------------------------
-- Signing out a device from the dashboard deletes its row immediately, revoking
-- all associated access and refresh tokens in real time.

CREATE TABLE IF NOT EXISTS user_sessions (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  device_name        TEXT NOT NULL DEFAULT 'Unknown device',
  browser            TEXT NOT NULL DEFAULT 'Unknown',
  os                 TEXT,
  ip_address         TEXT,
  remember_me        INTEGER NOT NULL DEFAULT 0,
  refresh_token_hash TEXT,
  prev_token_hash    TEXT,
  prev_grace_until   TEXT,
  expires_at         TEXT,
  last_active        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  is_current         INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions (user_id, last_active DESC);
CREATE INDEX IF NOT EXISTS idx_user_sessions_refresh ON user_sessions (refresh_token_hash) WHERE refresh_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_sessions_prev ON user_sessions (prev_token_hash) WHERE prev_token_hash IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 5. PASSWORD_RESET_TOKENS — Single-Use 15-Minute Recovery Links
-- -----------------------------------------------------------------------------
-- Generates a random token on password reset request; stores only its SHA-256 hash.

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,                       -- SHA-256(raw_reset_token)
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens (user_id);


-- -----------------------------------------------------------------------------
-- 6. ECOSYSTEM_APPS — Registered "Sign in with Gothwad" OAuth 2.0 Clients
-- -----------------------------------------------------------------------------
-- `redirect_uris` is a JSON array string (e.g. '["https://mail.example.com/auth/callback"]').
-- `secret_hash` NULL indicates a public client (PKCE S256 required).

CREATE TABLE IF NOT EXISTS ecosystem_apps (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  description   TEXT,
  icon          TEXT,
  redirect_uris TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(redirect_uris)),
  is_verified   INTEGER NOT NULL DEFAULT 0,
  client_id     TEXT UNIQUE,
  secret_hash   TEXT,
  homepage_url  TEXT,
  is_core       INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO ecosystem_apps (id, client_id, name, description, icon, is_verified, is_core) VALUES
  ('gothwad-meet',     'gothwad-meet',     'Bansify Meet',              'Video meetings for your Bansify Account', 'video',          1, 1),
  ('gothwad-mail',     'gothwad-mail',     'Bansify Mail',              'username inbox for your Bansify Account', 'mail',           1, 1),
  ('bansify-store',       'bansify-store',       'Bansify Store',                'Apps and add-ons for Bansify Store',         'store',          1, 1),
  ('gothwad-drive',    'gothwad-drive',    'Bansify Drive',             'Files and folders on your account',       'hard-drive',     1, 1),
  ('gothwad-notes',    'gothwad-notes',    'Bansify Notes',             'Notes and lists, synced',                 'file-text',      1, 1),
  ('gothwad-calendar', 'gothwad-calendar', 'Bansify Calendar',          'Events and reminders',                    'calendar',       1, 1),
  ('gothwad-contacts', 'gothwad-contacts', 'Bansify Contacts',          'People and addresses',                    'users',          1, 1),
  ('gothwad-tube',     'gothwad-tube',     'Bansify Tube (PlusTube)',   'Video — PlusTube',                        'play',           1, 0),
  ('gothwad-chat',     'gothwad-chat',     'GrixChat (Bansify Chat)',   'Messaging',                               'message-circle', 1, 0),
  ('gothwad-indogram', 'gothwad-indogram', 'Indogram',                  'Telegram-style chat',                     'send',           1, 0)
ON CONFLICT (id) DO UPDATE SET
  client_id   = COALESCE(ecosystem_apps.client_id, excluded.client_id),
  name        = excluded.name,
  description = excluded.description,
  icon        = excluded.icon,
  is_core     = excluded.is_core;


-- -----------------------------------------------------------------------------
-- 7. APP_AUTHORIZATIONS — User Grants for Ecosystem Apps
-- -----------------------------------------------------------------------------
-- `scopes` is a JSON array string (e.g. '["profile","email","offline_access"]').

CREATE TABLE IF NOT EXISTS app_authorizations (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  app_id       TEXT NOT NULL REFERENCES ecosystem_apps (id) ON DELETE CASCADE,
  scopes       TEXT NOT NULL DEFAULT '["profile","email"]' CHECK (json_valid(scopes)),
  granted_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, app_id)
);

CREATE INDEX IF NOT EXISTS idx_app_auth_user ON app_authorizations (user_id);


-- -----------------------------------------------------------------------------
-- 8. OAUTH_AUTH_CODES — One-Time 5-Minute OAuth Authorization Codes
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS oauth_auth_codes (
  code                  TEXT PRIMARY KEY,
  client_id             TEXT NOT NULL,
  user_id               TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  redirect_uri          TEXT NOT NULL,
  scopes                TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(scopes)),
  code_challenge        TEXT,
  code_challenge_method TEXT,
  expires_at            TEXT NOT NULL,
  used                  INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_oauth_codes_user ON oauth_auth_codes (user_id);


-- -----------------------------------------------------------------------------
-- 9. OAUTH_REFRESH_TOKENS — Long-Lived App Refresh Tokens (SHA-256 Hashed Only)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
  id         TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  client_id  TEXT NOT NULL,
  scopes     TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(scopes)),
  expires_at TEXT NOT NULL,
  revoked    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_oauth_refresh_user ON oauth_refresh_tokens (user_id);
