/** Local release/restore rehearsals with synthetic data only, never remote infrastructure. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createLocalD1 } from '../tools/local-d1.mjs';
import { getDb } from '../cloudflare-worker/src/db.ts';
import { makeEnv, BrowserJar, seedAccount } from './helpers/multi-account-harness.mjs';
import { safeNextUrl } from '../src/lib/accounts.ts';
import { resolveSafeRedirectTarget } from '../cloudflare-worker/src/cookies.ts';
import { OAUTH_STATE_SCHEMA } from '../cloudflare-worker/src/oauth-schema.ts';

test('security migrations 10 and core bootstrap are additive and repeatable', async () => {
  const env = makeEnv();
  try {
    await getDb(env);
    const sql = readFileSync(new URL('../sql/10_oauth_credential_bindings.sql', import.meta.url), 'utf8');
    assert.doesNotMatch(sql, /\b(?:DROP TABLE|ALTER TABLE|PRAGMA)\b/i);
    await env.DB.exec(sql); await env.DB.exec(sql);
    for (const statement of OAUTH_STATE_SCHEMA) await env.DB.prepare(statement).run();
    assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM ecosystem_apps WHERE id = 'bansify-store'").first()).n, 1);
  } finally { env.DB.close(); }
});
test('synthetic SQLite backup restores user data, sessions, and revoked OAuth state', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'accounts-restore-'));
  const env0 = makeEnv();
  let restored;
  try {
    const owner = await seedAccount(env0, { username: 'restoreuser', firstName: 'Restore', lastName: 'User' });
    await env0.DB.prepare(`INSERT INTO oauth_refresh_tokens
      (id, token_hash, user_id, client_id, scopes, expires_at, revoked)
      VALUES ('revoked-restore-token', 'synthetic-revoked-hash', ?, 'bansify-store', '[]', '2099-01-01', 1)`)
      .bind(owner.data.user.id).run();
    const file = path.join(directory, 'synthetic-backup.sqlite');
    await env0.DB.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    restored = createLocalD1(file);
    const env = makeEnv({ DB: restored });
    await getDb(env);
    assert.equal((await restored.prepare("SELECT revoked FROM oauth_refresh_tokens WHERE id = 'revoked-restore-token'").first()).revoked, 1);
    assert.equal((await new BrowserJar().fetch(env, '/api/auth/me')).status, 401);
  } finally { restored?.close(); env0.DB.close(); rmSync(directory, { recursive: true, force: true }); }
});
test('authoritative documentation matches the ten-slot cookie and authuser contract', () => {
  const types = readFileSync(new URL('../cloudflare-worker/src/types.ts', import.meta.url), 'utf8');
  assert.match(types, /ACCOUNT_SLOTS = \['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'\]/);
  const docs = ['../README.md', '../docs/ARCHITECTURE.md', '../docs/SECURITY_OWNER_CHECKLIST.md',
    '../docs/SECURITY_RELEASE_READINESS.md', '../docs/SSO_TRUST_AND_OAUTH.md'];
  for (const doc of docs) {
    const text = readFileSync(new URL(doc, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /five slots|five accounts|five account slots|u\/0\.\.4|eleven slots|u\/0\.\.10/i, doc);
  }
});

test('browser and server redirects reject untrusted siblings, credentials, HTTP and backslash confusion', () => {
  const previous = globalThis.location;
  globalThis.location = new URL('https://accounts.bansify.com/signin');
  const env = makeEnv();
  const request = new Request('https://api.bansify.com/api/auth/switch');
  try {
    const rejected = ['https://unclaimed.bansify.com/inbox', 'http://mail.bansify.com/inbox',
      'https://user:password@mail.bansify.com/inbox', '//evil.example', '/\\evil.example', '/\n/evil.example'];
    for (const raw of rejected) {
      assert.equal(safeNextUrl(raw, '/fallback'), '/fallback', raw);
      assert.equal(resolveSafeRedirectTarget(raw, request, env), env.AUTH_HUB_URL + '/u/0/me', raw);
    }
    assert.equal(safeNextUrl('https://mail.bansify.com/inbox'), 'https://mail.bansify.com/inbox');
    assert.equal(safeNextUrl('/u/1/me'), '/u/1/me');
  } finally { globalThis.location = previous; env.DB.close(); }
});
