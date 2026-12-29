/**
 * =============================================================================
 * D1 SCHEMA BOOTSTRAP & ERROR ISOLATION (`getDb`, `authQuery`, `oauthQuery`)
 * =============================================================================
 * Cold-start safe via WeakMap: initializes core/security tables + ecosystem seeds
 * automatically. Migration-dependent native setup is isolated in native-db.ts
 * so an optional OAuth schema upgrade cannot take browser authentication offline.
 */

import { FIRST_PARTY_COLUMNS } from './first-party.ts';
import type { D1Database, D1PreparedStatement, Env } from './types.ts';
import { OAUTH_STATE_SCHEMA } from './oauth-schema.ts';

const initializedDbs = new WeakMap<object, Promise<void>>();

const BOOTSTRAP_STATEMENTS: string[] = [
  ...OAUTH_STATE_SCHEMA,
  `CREATE TABLE IF NOT EXISTS auth_schema_versions (version TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS used_nonces (
    jti TEXT PRIMARY KEY,
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_used_nonces_expiry ON used_nonces (expires_at)`,
  `CREATE TABLE IF NOT EXISTS users (
    id                   TEXT PRIMARY KEY,
    username             TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash        TEXT NOT NULL,
    google_sub           TEXT,
    google_email         TEXT,
    created_passwordless INTEGER NOT NULL DEFAULT 0,
    password_changed_at  TEXT,
    created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_username ON users (username)`,
  `CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS profiles (
    id                      TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    username                TEXT NOT NULL UNIQUE COLLATE NOCASE,
    first_name              TEXT NOT NULL DEFAULT '',
    last_name               TEXT NOT NULL DEFAULT '',
    recovery_email          TEXT,
    recovery_email_verified INTEGER NOT NULL DEFAULT 0,
    recovery_token_jti      TEXT,
    phone_number            TEXT,
    avatar_url              TEXT,
    date_of_birth           TEXT,
    gender                  TEXT,
    two_factor_enabled      INTEGER NOT NULL DEFAULT 0,
    storage_used_bytes      INTEGER NOT NULL DEFAULT 0,
    storage_limit_bytes     INTEGER NOT NULL DEFAULT 16106127360,
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_profiles_phone ON profiles (phone_number) WHERE phone_number IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS user_sessions (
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
  )`,
  `CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions (user_id, last_active DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_user_sessions_refresh ON user_sessions (refresh_token_hash) WHERE refresh_token_hash IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_user_sessions_prev ON user_sessions (prev_token_hash) WHERE prev_token_hash IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    used       INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens (user_id)`,
  `CREATE TABLE IF NOT EXISTS ecosystem_apps (
    id            TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    description   TEXT,
    icon          TEXT,
    redirect_uris TEXT NOT NULL DEFAULT '[]',
    is_verified   INTEGER NOT NULL DEFAULT 0,
    client_id     TEXT UNIQUE,
    secret_hash   TEXT,
    homepage_url  TEXT,
    is_core       INTEGER NOT NULL DEFAULT 0,
    ${FIRST_PARTY_COLUMNS},
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `INSERT INTO ecosystem_apps (id, client_id, name, description, icon, is_verified, is_core) VALUES
    ('gothwad-meet',     'gothwad-meet',     'Bansify Meet',              'Video meetings for your Bansify Account', 'video',          1, 1),
    ('gothwad-mail',     'gothwad-mail',     'Bansify Mail',              'username inbox for your Bansify Account', 'mail',           1, 1),
    ('bansify-store',       'bansify-store',       'Bansify Store',                'Apps and add-ons for Bansify Store',         'store',          1, 1),
    ('gothwad-drive',    'gothwad-drive',    'Bansify Drive',             'Files and folders on your account',       'hard-drive',     1, 1),
    ('gothwad-notes',    'gothwad-notes',    'Bansify Notes',             'Notes and lists, synced',                 'file-text',      1, 1),
    ('gothwad-calendar', 'gothwad-calendar', 'Bansify Calendar',          'Events and reminders',                    'calendar',       1, 1),
    ('gothwad-contacts', 'gothwad-contacts', 'Bansify Contacts',          'People and addresses',                    'users',          1, 1),
    ('gothwad-tube',     'gothwad-tube',     'Bansify Tube (PlusTube)',   'Video - PlusTube',                        'play',           1, 0),
    ('gothwad-chat',     'gothwad-chat',     'GrixChat (Bansify Chat)',   'Messaging',                               'message-circle', 1, 0),
    ('gothwad-indogram', 'gothwad-indogram', 'Indogram',                  'Telegram-style chat',                     'send',           1, 0),
    ('gothwad-ai',       'gothwad-ai',       'Bansify AI',                'Chat with Bansify AI on web and Android', 'sparkles',       1, 1)
  ON CONFLICT (id) DO UPDATE SET name = excluded.name, description = excluded.description`,
  `CREATE TABLE IF NOT EXISTS app_authorizations (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    app_id       TEXT NOT NULL REFERENCES ecosystem_apps (id) ON DELETE CASCADE,
    scopes       TEXT NOT NULL DEFAULT '["profile","email"]',
    granted_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    last_used_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE (user_id, app_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_app_auth_user ON app_authorizations (user_id)`,
  `CREATE TABLE IF NOT EXISTS oauth_auth_codes (
    code                  TEXT PRIMARY KEY,
    client_id             TEXT NOT NULL,
    user_id               TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    redirect_uri          TEXT NOT NULL,
    scopes                TEXT NOT NULL DEFAULT '[]',
    code_challenge        TEXT,
    code_challenge_method TEXT,
    expires_at            TEXT NOT NULL,
    used                  INTEGER NOT NULL DEFAULT 0,
    created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_codes_user ON oauth_auth_codes (user_id)`,
  `CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (
    id         TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    client_id  TEXT NOT NULL,
    scopes     TEXT NOT NULL DEFAULT '[]',
    expires_at TEXT NOT NULL,
    revoked    INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_refresh_user ON oauth_refresh_tokens (user_id)`,
  `CREATE TABLE IF NOT EXISTS account_activity (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type       TEXT NOT NULL,
    title      TEXT NOT NULL,
    detail     TEXT,
    ip_address TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_account_activity_user ON account_activity (user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS user_avatars (
    user_id    TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    mime_type  TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    data       BLOB NOT NULL,
    byte_size  INTEGER NOT NULL,
    etag       TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sync_key_vault (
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
  )`,
  `CREATE TABLE IF NOT EXISTS sync_key_audit_log (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL,
    action     TEXT NOT NULL CHECK (action IN ('create', 'unlock_ok', 'unlock_fail', 'change_ok', 'change_fail', 'reset', 'wipe_vault')),
    ip_hash    TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sync_key_audit_user ON sync_key_audit_log (user_id, created_at DESC)`,
];

function buildDefaultCallbackSeedStatements(db: D1Database, rawDomain?: string): D1PreparedStatement[] {
  const domain = (rawDomain || '').trim().toLowerCase();
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)) {
    return [];
  }
  const defaults: Array<[string, string[]]> = [
    ['gothwad-meet', [`https://meet.${domain}/auth/callback`, `https://meet.${domain}/oauth/callback`]],
    ['gothwad-mail', [`https://mail.${domain}/auth/callback`, `https://mail.${domain}/oauth/callback`]],
    [
      'bansify-store',
      [
        'bansifystore://oauth/callback',
        `https://store.${domain}/auth/callback`,
        `https://storeconsole.${domain}/auth/callback`,
        `https://storeadmin.${domain}/auth/callback`,
        `https://storeapp.${domain}/auth/callback`,
        'http://localhost:3000/auth/callback',
        'http://localhost:5173/auth/callback',
      ],
    ],
    ['gothwad-drive', [`https://drive.${domain}/auth/callback`, `https://drive.${domain}/oauth/callback`]],
    ['gothwad-notes', [`https://notes.${domain}/oauth/callback`, `https://notes.${domain}/auth/callback`]],
    ['gothwad-ai', [`https://ai.${domain}/oauth/callback`, `https://ai.${domain}/auth/callback`, 'com.bansify.ai:/oauth/callback']],
    ['gothwad-tube', [`https://plustube.${domain}/auth/callback`, `https://tube.${domain}/auth/callback`]],
    ['gothwad-chat', [`https://grixchat.${domain}/auth/callback`, `https://chat.${domain}/auth/callback`]],
    ['gothwad-indogram', [`https://indogram.${domain}/auth/callback`]],
  ];
  return defaults.map(([id, uris]) =>
    db
      .prepare("UPDATE ecosystem_apps SET redirect_uris = ? WHERE id = ? AND (redirect_uris IS NULL OR redirect_uris = '[]')")
      .bind(JSON.stringify(uris), id),
  );
}

export class DatabaseUnavailableError extends Error {
  constructor(message = 'Database temporarily unavailable') {
    super(message);
  }
}

export class OAuthDatabaseError extends Error {
  constructor() {
    super('OAuth database temporarily unavailable');
  }
}

export async function getDb(env: Env): Promise<D1Database> {
  if (!env.DB) {
    throw new DatabaseUnavailableError(
      "Cloudflare D1 binding 'DB' is missing. Add [[d1_databases]] binding = 'DB' in wrangler.toml.",
    );
  }
  const key = env.DB as unknown as object;
  let pending = initializedDbs.get(key);
  if (!pending) {
    pending = (async () => {
      // Skip 35+ DDL and seed writes in production once the schema is already initialized.
      const ready = await env.DB.prepare(
        "SELECT version FROM auth_schema_versions WHERE version IN ('15_bansify_store_client', 'core_v1_bootstrapped') LIMIT 1",
      ).first().catch(() => null);
      if (ready) return;

      const statements = [
        ...BOOTSTRAP_STATEMENTS.map((sql) => env.DB.prepare(sql)),
        ...buildDefaultCallbackSeedStatements(env.DB, env.APP_DOMAIN),
        env.DB.prepare("INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('core_v1_bootstrapped')"),
      ];
      await env.DB.batch(statements);
    })().catch((err) => {
      initializedDbs.delete(key);
      throw err instanceof DatabaseUnavailableError ? err : new DatabaseUnavailableError();
    });
    initializedDbs.set(key, pending);
  }
  await pending;
  return env.DB;
}

export async function authQuery<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof DatabaseUnavailableError || err instanceof OAuthDatabaseError) throw err;
    throw new DatabaseUnavailableError('Database temporarily unavailable');
  }
}

export async function oauthQuery<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch {
    throw new OAuthDatabaseError();
  }
}
