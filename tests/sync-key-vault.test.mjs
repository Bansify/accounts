/**
 * Automated tests for the account-level Encryption Sync PIN vault (`/api/sync/key/*`)
 * covering migration 0020, cookie + OAuth Bearer auth, atomic lockout (5/8/10),
 * salt suppression during lockout, pepper v2 / missing-pepper 503 / v1->v2 upgrade,
 * KDF & payload validation, wipe confirmation header, audit IP hashing, CORS, and rate limits.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import worker from '../cloudflare-worker/src/index.ts';
import { resetSyncKeyRateLimits } from '../cloudflare-worker/src/sync-key-security.ts';
import { createSyncKeyEnvelope, rewrapSyncKeyEnvelope, unwrapSyncKey } from '../src/lib/syncPinCrypto.ts';
import { makeEnv, seedAccount } from './helpers/multi-account-harness.mjs';

const PEPPER = 'test-server-sync-pin-pepper-secret-2026';

async function setupFixture(envOverrides = {}) {
  const env = makeEnv(envOverrides);
  await env.DB.exec(readFileSync('sql/01_core_schema.sql', 'utf8'));
  await env.DB.exec(readFileSync('sql/10_oauth_credential_bindings.sql', 'utf8'));
  await env.DB.exec(readFileSync('migrations/0014_first_party_native.sql', 'utf8'));
  await env.DB.exec(readFileSync('migrations/0017_browser_first_party.sql', 'utf8'));
  await env.DB.exec(readFileSync('migrations/0020_sync_key_vault.sql', 'utf8'));
  const seeded = await seedAccount(env, { username: 'vaultuser', firstName: 'Vault', lastName: 'User' });
  const userId = seeded.data.user.id;
  return { env, jar: seeded.jar, userId };
}

test('migration 0020 is idempotent and CORS exposes Retry-After and X-Confirm-Vault-Wipe', async () => {
  const { env } = await setupFixture();
  await env.DB.exec(readFileSync('migrations/0020_sync_key_vault.sql', 'utf8'));
  const versionRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM auth_schema_versions WHERE version = '20_sync_key_vault'",
  ).first();
  assert.equal(Number(versionRow.n), 1);

  const preflight = await worker.fetch(
    new Request('https://api.bansify.com/api/sync/key', {
      method: 'OPTIONS',
      headers: { Origin: 'https://accounts.bansify.com' },
    }),
    env,
  );
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods') || '', /\bPUT\b/);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers') || '', /X-Confirm-Vault-Wipe/i);
  assert.match(preflight.headers.get('Access-Control-Expose-Headers') || '', /Retry-After/i);
});

test('full lifecycle works via session cookie AND OAuth Bearer token with wipe confirmation and IP hashing', async () => {
  const { env, jar, userId } = await setupFixture({ SYNC_PIN_PEPPER: PEPPER });
  const rawIp = '203.0.113.42';

  // Status before creation
  const status0 = await (await jar.fetch(env, '/api/sync/key/status')).json();
  assert.equal(status0.ok, true);
  assert.equal(status0.exists, false);
  assert.equal(status0.pepperProtected, true);

  // Params before creation -> 404
  const params404 = await jar.fetch(env, '/api/sync/key/params');
  assert.equal(params404.status, 404);
  assert.equal((await params404.json()).error, 'key_not_found');

  // Create vault with real Web Crypto envelope
  const env1 = await createSyncKeyEnvelope({ accountId: userId, pin: '482915', iterations: 100_000 });
  const putRes = await jar.fetch(env, '/api/sync/key', {
    method: 'PUT',
    headers: { 'CF-Connecting-IP': rawIp },
    body: env1,
  });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.headers.get('Cache-Control'), 'no-store');
  assert.equal(putRes.headers.get('X-Content-Type-Options'), 'nosniff');
  const created = await putRes.json();
  assert.equal(created.version, 1);
  assert.equal(created.verifierVersion, 2);
  assert.equal(created.pepperProtected, true);

  // Duplicate PUT -> 409
  const dupRes = await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: env1 });
  assert.equal(dupRes.status, 409);
  assert.equal((await dupRes.json()).error, 'key_already_exists');

  // Mint OAuth Bearer token and verify non-browser Bearer access (no Origin header)
  const tokenRes = await jar.fetch(env, '/api/auth/sync-token', { method: 'POST' });
  const { access_token: bearer } = await tokenRes.json();

  const bearerUnlock = await worker.fetch(
    new Request('https://api.bansify.com/api/sync/key/unlock', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
        'CF-Connecting-IP': rawIp,
      },
      body: JSON.stringify({ pinAuthHash: env1.pinAuthHash }),
    }),
    env,
  );
  assert.equal(bearerUnlock.status, 200);
  const unlocked = await bearerUnlock.json();
  assert.equal(unlocked.pepperProtected, true);
  const masterKey = await unwrapSyncKey({
    accountId: userId,
    pin: '482915',
    wrappedKey: unlocked.wrappedKey,
    salt: unlocked.salt,
    iv: unlocked.iv,
    kdfIterations: unlocked.kdfIterations,
  });

  // Change PIN via Bearer token
  const rewrap = await rewrapSyncKeyEnvelope({
    accountId: userId,
    currentPin: '482915',
    currentPinAuthHash: env1.pinAuthHash,
    newPin: '739164',
    wrappedKey: unlocked.wrappedKey,
    salt: unlocked.salt,
    iv: unlocked.iv,
    kdfIterations: unlocked.kdfIterations,
  });
  const changeRes = await worker.fetch(
    new Request('https://api.bansify.com/api/sync/key/change', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(rewrap),
    }),
    env,
  );
  assert.equal(changeRes.status, 200);
  const changed = await changeRes.json();
  assert.equal(changed.version, 2);

  // Confirm masterKey preserved
  const unlock2 = await (await jar.fetch(env, '/api/sync/key/unlock', {
    method: 'POST',
    body: { pinAuthHash: rewrap.newPinAuthHash },
  })).json();
  const unwrapped2 = await unwrapSyncKey({
    accountId: userId,
    pin: '739164',
    wrappedKey: unlock2.wrappedKey,
    salt: unlock2.salt,
    iv: unlock2.iv,
    kdfIterations: unlock2.kdfIterations,
  });
  assert.equal(unwrapped2, masterKey);

  // DELETE ?wipeVault=1 requires confirmation header
  const missingConfirm = await jar.fetch(env, '/api/sync/key?wipeVault=1', { method: 'DELETE' });
  assert.equal(missingConfirm.status, 400);
  assert.equal((await missingConfirm.json()).error, 'confirmation_required');

  const wipeRes = await jar.fetch(env, '/api/sync/key?wipeVault=1', {
    method: 'DELETE',
    headers: { 'X-Confirm-Vault-Wipe': 'WIPE_MY_SYNC_VAULT' },
  });
  assert.equal(wipeRes.status, 200);
  assert.deepEqual(await wipeRes.json(), { ok: true, wipedVault: true });

  // Audit log stores hashed IP only, never raw IP
  const logs = (await env.DB.prepare('SELECT action, ip_hash FROM sync_key_audit_log WHERE user_id = ?').bind(userId).all()).results;
  assert.ok(logs.length >= 4);
  const expectedIpHash = createHash('sha256').update(`sync_key_ip:${rawIp}`).digest('hex').slice(0, 24);
  for (const row of logs) {
    assert.notEqual(row.ip_hash, rawIp);
    assert.match(row.ip_hash, /^[0-9a-f]{24}$/);
  }
  assert.ok(logs.some((r) => r.ip_hash === expectedIpHash));
});

test('atomic lockout enforces 5/8/10 schedule, suppresses salt during lock, and handles parallel race', async () => {
  const { env, jar, userId } = await setupFixture({ SYNC_PIN_PEPPER: PEPPER });
  const envelope = await createSyncKeyEnvelope({ accountId: userId, pin: '482915', iterations: 100_000 });
  const wrongAuth = 'A'.repeat(43);
  await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: envelope });

  // Attempts 1..4 -> 403
  for (let i = 1; i <= 4; i++) {
    const res = await jar.fetch(env, '/api/sync/key/unlock', { method: 'POST', body: { pinAuthHash: wrongAuth } });
    assert.equal(res.status, 403);
    const data = await res.json();
    assert.equal(data.error, 'wrong_pin');
    assert.equal(data.attemptsRemaining, 10 - i);
  }

  // Attempt 5 -> 429 15m cooldown + salt suppressed on /params
  const fail5 = await jar.fetch(env, '/api/sync/key/unlock', { method: 'POST', body: { pinAuthHash: wrongAuth } });
  assert.equal(fail5.status, 429);
  const retry5 = Number(fail5.headers.get('Retry-After'));
  assert.ok(retry5 >= 890 && retry5 <= 905, `Expected ~900s Retry-After, got ${retry5}`);
  const paramsLocked5 = await jar.fetch(env, '/api/sync/key/params');
  assert.equal(paramsLocked5.status, 429);
  const locked5Body = await paramsLocked5.json();
  assert.equal('salt' in locked5Body, false);

  // Expire cooldown, fail 6..7 -> 403, fail 8 -> 429 1h cooldown
  await env.DB.prepare('UPDATE sync_key_vault SET locked_until = 0 WHERE user_id = ?').bind(userId).run();
  for (let i = 6; i <= 7; i++) {
    const res = await jar.fetch(env, '/api/sync/key/unlock', { method: 'POST', body: { pinAuthHash: wrongAuth } });
    assert.equal(res.status, 403);
  }
  const fail8 = await jar.fetch(env, '/api/sync/key/unlock', { method: 'POST', body: { pinAuthHash: wrongAuth } });
  assert.equal(fail8.status, 429);
  const retry8 = Number(fail8.headers.get('Retry-After'));
  assert.ok(retry8 >= 3590 && retry8 <= 3605, `Expected ~3600s Retry-After, got ${retry8}`);
  const paramsLocked8 = await jar.fetch(env, '/api/sync/key/params');
  assert.equal(paramsLocked8.status, 429);
  assert.equal('salt' in (await paramsLocked8.json()), false);

  // Expire cooldown, fail 9 -> 403, then parallel burst at attempt 9 allows only 1 reservation before permanent lock
  await env.DB.prepare('UPDATE sync_key_vault SET locked_until = 0 WHERE user_id = ?').bind(userId).run();
  const fail9 = await jar.fetch(env, '/api/sync/key/unlock', { method: 'POST', body: { pinAuthHash: wrongAuth } });
  assert.equal(fail9.status, 403);
  assert.equal((await fail9.json()).attemptsRemaining, 1);

  const raceResults = await Promise.all(
    Array.from({ length: 4 }, () =>
      jar.fetch(env, '/api/sync/key/unlock', { method: 'POST', body: { pinAuthHash: wrongAuth } }),
    ),
  );
  for (const r of raceResults) assert.equal(r.status, 423);
  const row = await env.DB.prepare('SELECT failed_attempts, permanently_locked FROM sync_key_vault WHERE user_id = ?')
    .bind(userId)
    .first();
  assert.equal(Number(row.failed_attempts), 10);
  assert.equal(Number(row.permanently_locked), 1);

  // Salt suppressed when permanently locked
  const paramsPerm = await jar.fetch(env, '/api/sync/key/params');
  assert.equal(paramsPerm.status, 423);
  assert.equal('salt' in (await paramsPerm.json()), false);
});

test('pepper v1->v2 silent upgrade and missing-pepper 503 without burning attempts', async () => {
  const { env, jar, userId } = await setupFixture();
  const envelope = await createSyncKeyEnvelope({ accountId: userId, pin: '504829', iterations: 100_000 });

  // Create without pepper -> verifier_version = 1
  const createRes = await (await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: envelope })).json();
  assert.equal(createRes.verifierVersion, 1);
  assert.equal(createRes.pepperProtected, false);

  // Unlock WITH pepper -> silently upgrades to v2
  const envWithPepper = { ...env, SYNC_PIN_PEPPER: PEPPER };
  const upgradeRes = await jar.fetch(envWithPepper, '/api/sync/key/unlock', {
    method: 'POST',
    body: { pinAuthHash: envelope.pinAuthHash },
  });
  assert.equal(upgradeRes.status, 200);
  assert.equal((await upgradeRes.json()).pepperProtected, true);
  const upgradedRow = await env.DB.prepare('SELECT verifier_version, failed_attempts FROM sync_key_vault WHERE user_id = ?')
    .bind(userId)
    .first();
  assert.equal(Number(upgradedRow.verifier_version), 2);
  assert.equal(Number(upgradedRow.failed_attempts), 0);

  // Unlock WITHOUT pepper on v2 row -> 503 server_misconfigured, 0 attempts burned
  const misconf = await jar.fetch(env, '/api/sync/key/unlock', {
    method: 'POST',
    body: { pinAuthHash: envelope.pinAuthHash },
  });
  assert.equal(misconf.status, 503);
  assert.equal((await misconf.json()).error, 'server_misconfigured');
  const after503 = await env.DB.prepare('SELECT failed_attempts FROM sync_key_vault WHERE user_id = ?')
    .bind(userId)
    .first();
  assert.equal(Number(after503.failed_attempts), 0);
});

test('KDF validation, payload size limit, and per-user rate limits enforce bounds', async () => {
  const { env, jar, userId } = await setupFixture({ SYNC_PIN_PEPPER: PEPPER });
  const good = await createSyncKeyEnvelope({ accountId: userId, pin: '918274', iterations: 100_000 });

  // Bad kdfAlgo / iterations / salt / body > 4 KB
  assert.equal((await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: { ...good, kdfAlgo: 'scrypt' } })).status, 400);
  assert.equal((await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: { ...good, kdfIterations: 50_000 } })).status, 400);
  assert.equal((await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: { ...good, kdfIterations: 1_500_000 } })).status, 400);
  assert.equal((await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: { ...good, kdfIterations: 210_000.5 } })).status, 400);
  assert.equal((await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: { ...good, salt: 'bad!' } })).status, 400);
  assert.equal((await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: { ...good, padding: 'x'.repeat(5000) } })).status, 413);

  // Per-user DELETE rate limit: 3 allowed per 10 min, 4th returns 429
  resetSyncKeyRateLimits(env.DB, env);
  for (let i = 0; i < 3; i++) {
    const r = await jar.fetch(env, '/api/sync/key', { method: 'DELETE' });
    assert.equal(r.status, 200);
  }
  const fourthDelete = await jar.fetch(env, '/api/sync/key', { method: 'DELETE' });
  assert.equal(fourthDelete.status, 429);
  assert.equal((await fourthDelete.json()).error, 'rate_limited');
});

test('auto-creates missing Sync PIN tables on already-initialized D1 instead of returning 500', async () => {
  const { env, jar, userId } = await setupFixture({ SYNC_PIN_PEPPER: PEPPER });
  await env.DB.exec(`
    INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('15_bansify_store_client');
    DROP TABLE IF EXISTS sync_key_vault;
    DROP TABLE IF EXISTS sync_key_audit_log;
    DELETE FROM auth_schema_versions WHERE version = '20_sync_key_vault';
  `);

  const statusRes = await jar.fetch(env, '/api/sync/key/status');
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.ok, true);
  assert.equal(statusJson.exists, false);

  const envelope = await createSyncKeyEnvelope({ accountId: userId, pin: '482916', iterations: 100_000 });
  const putRes = await jar.fetch(env, '/api/sync/key', { method: 'PUT', body: envelope });
  assert.equal(putRes.status, 200);

  const verRow = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM auth_schema_versions WHERE version = '20_sync_key_vault'",
  ).first();
  assert.equal(Number(verRow.n), 1);
});
