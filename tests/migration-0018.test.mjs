/** Verifies migration 0018 preserves live users, Google links, recovery state, and active refresh sessions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLocalD1 } from '../tools/local-d1.mjs';
import { getDb } from '../cloudflare-worker/src/db.ts';
import { hashPassword, sha256Hex } from '../cloudflare-worker/src/crypto.ts';
import { rotateSessionRefreshToken } from '../cloudflare-worker/src/sessions.ts';
import { fetchProfile } from '../cloudflare-worker/src/users.ts';
import { makeEnv } from './helpers/multi-account-harness.mjs';

test('migration 0018 backfills legacy Google, recovery, password history, and active sessions cleanly', async () => {
  const db = createLocalD1(':memory:');
  try {
    // Reconstruct pre-Phase-3 schema snapshot from sql files.
    await db.exec(`
      CREATE TABLE auth_schema_versions (version TEXT PRIMARY KEY);
      CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
      CREATE TABLE profiles (id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, username TEXT NOT NULL UNIQUE COLLATE NOCASE, first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', recovery_email TEXT, phone_number TEXT, avatar_url TEXT, date_of_birth TEXT, gender TEXT, two_factor_enabled INTEGER NOT NULL DEFAULT 0, storage_used_bytes INTEGER NOT NULL DEFAULT 0, storage_limit_bytes INTEGER NOT NULL DEFAULT 16106127360, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
      CREATE TABLE user_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, device_name TEXT NOT NULL DEFAULT 'Unknown device', browser TEXT NOT NULL DEFAULT 'Unknown', os TEXT, ip_address TEXT, remember_me INTEGER NOT NULL DEFAULT 0, last_active TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), is_current INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
      CREATE TABLE auth_refresh_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, session_id TEXT REFERENCES user_sessions(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
      CREATE TABLE password_reset_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
      CREATE TABLE ecosystem_apps (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, icon TEXT, redirect_uris TEXT NOT NULL DEFAULT '[]', is_verified INTEGER NOT NULL DEFAULT 0, client_id TEXT UNIQUE, secret_hash TEXT, homepage_url TEXT, is_core INTEGER NOT NULL DEFAULT 0, first_party INTEGER NOT NULL DEFAULT 0, android_package TEXT, android_cert_sha256 TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1, allowed_scopes TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')));
      CREATE TABLE oauth_auth_codes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL, redirect_uri TEXT NOT NULL, scopes TEXT NOT NULL DEFAULT '[]', expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE oauth_refresh_tokens (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, user_id TEXT NOT NULL, client_id TEXT NOT NULL, scopes TEXT NOT NULL DEFAULT '[]', expires_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE oauth_credential_bindings (credential_hash TEXT PRIMARY KEY, kind TEXT NOT NULL, user_id TEXT NOT NULL, client_id TEXT NOT NULL, grant_id TEXT NOT NULL, password_snapshot TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE account_activity (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE auth_passkeys (id TEXT PRIMARY KEY, user_id TEXT NOT NULL);
      CREATE TABLE auth_passkey_challenges (token_hash TEXT PRIMARY KEY);
      CREATE TABLE auth_mfa_factors (user_id TEXT PRIMARY KEY);
      CREATE TABLE auth_rate_limits (bucket TEXT PRIMARY KEY, hits INTEGER, expires_at INTEGER);
      CREATE TABLE verified_recovery_emails (user_id TEXT PRIMARY KEY, email TEXT NOT NULL, verified_at TEXT NOT NULL);
      CREATE TABLE recovery_email_changes (token_hash TEXT PRIMARY KEY);
      CREATE TABLE auth_google_methods (id TEXT PRIMARY KEY, issuer TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL, provider_email TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE auth_google_account_origins (user_id TEXT PRIMARY KEY, created_passwordless INTEGER NOT NULL DEFAULT 0);
    `);

    const pwHash = await hashPassword('LegacyPass123!');
    const rtRaw = 'a'.repeat(64);
    const rtHash = await sha256Hex(rtRaw);
    await db.prepare("INSERT INTO users (id, username, password_hash) VALUES ('u1', 'legacyone', ?)").bind(pwHash).run();
    await db.prepare("INSERT INTO profiles (id, username, first_name, recovery_email, two_factor_enabled) VALUES ('u1', 'legacyone', 'Legacy', 'verified@example.test', 1)").run();
    await db.prepare("INSERT INTO verified_recovery_emails VALUES ('u1', 'verified@example.test', '2026-01-01T00:00:00Z')").run();
    await db.prepare("INSERT INTO account_activity VALUES ('act1', 'u1', 'password_change', 'Changed', '2026-05-01T10:00:00Z')").run();
    await db.prepare("INSERT INTO auth_google_methods VALUES ('gm1', 'https://accounts.google.com', 'gsub-1', 'u1', 'g@gmail.com', '2026-02-01T00:00:00Z')").run();
    await db.prepare("INSERT INTO auth_google_account_origins VALUES ('u1', 1)").run();
    await db.prepare("INSERT INTO user_sessions (id, user_id) VALUES ('s1', 'u1')").run();
    await db.prepare("INSERT INTO auth_refresh_tokens VALUES (?, 'u1', 's1', '2099-01-01T00:00:00Z', 0, '2026-06-01T00:00:00Z')").bind(rtHash).run();

    await db.exec(readFileSync(new URL('../migrations/0018_simplify_accounts.sql', import.meta.url), 'utf8'));

    const env = makeEnv({ DB: db });
    await getDb(env);
    const profile = await fetchProfile(db, 'u1');
    assert.equal(profile.recovery_email_verified, 1);
    assert.equal(profile.password_changed_at, '2026-05-01T10:00:00Z');
    assert.equal(profile.google_linked, 1);
    assert.equal(profile.google_email, 'g@gmail.com');
    assert.equal(profile.two_factor_enabled, 0);

    const user = await db.prepare('SELECT google_sub, created_passwordless FROM users WHERE id = ?').bind('u1').first();
    assert.equal(user.google_sub, 'gsub-1');
    assert.equal(user.created_passwordless, 1);

    const rotated = await rotateSessionRefreshToken(db, env, rtRaw, 's1');
    assert.ok(rotated);
    assert.equal(rotated.user.id, 'u1');

    for (const dropped of ['auth_passkeys', 'auth_mfa_factors', 'auth_rate_limits', 'auth_google_methods', 'auth_refresh_tokens', 'verified_recovery_emails']) {
      assert.equal(await db.prepare('SELECT name FROM sqlite_master WHERE name = ?').bind(dropped).first(), null);
    }
  } finally {
    db.close();
  }
});
