/**
 * Unit tests for client-side Web Crypto Sync PIN integration (`src/lib/syncPinCrypto.ts`)
 * ensuring byte-for-byte compatibility with Android `SyncPinCrypto.kt`, plus
 * Worker `/api/auth/sync-token` minting and scope preservation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToBytes,
  clampKdfIterations,
  createSyncKeyEnvelope,
  deriveSyncPinKeys,
  rewrapSyncKeyEnvelope,
  SYNC_PIN_KDF_ALGO,
  unwrapSyncKey,
  validateSyncPin,
} from '../src/lib/syncPinCrypto.ts';
import { formatCooldown } from '../src/lib/syncPinApi.ts';
import worker from '../cloudflare-worker/src/index.ts';
import { makeEnv, seedAccount } from './helpers/multi-account-harness.mjs';
import { readFileSync } from 'node:fs';

test('validateSyncPin rejects invalid, repeated, sequential, and common weak PINs', () => {
  const rejected = [
    '',
    '12345',
    '1234567',
    '12ab56',
    '000000',
    '111111',
    '999999',
    '012345',
    '123456',
    '234567',
    '345678',
    '456789',
    '987654',
    '876543',
    '765432',
    '654321',
    '543210',
    '890123',
    '123123',
    '112233',
    '121212',
    '101010',
    '696969',
    '789456',
    '147258',
    '258000',
    '085200',
    '111222',
    '222333',
    '000111',
  ];
  for (const pin of rejected) {
    assert.ok(validateSyncPin(pin), `Expected PIN "${pin}" to be rejected`);
  }

  for (const strongPin of ['482915', '739164', '504829', '918274']) {
    assert.equal(validateSyncPin(strongPin), null, `Expected PIN "${strongPin}" to be accepted`);
  }
});

test('clampKdfIterations validates and clamps to 100,000..1,000,000', () => {
  assert.equal(clampKdfIterations(undefined), 210_000);
  assert.equal(clampKdfIterations(null), 210_000);
  assert.equal(clampKdfIterations(Number.NaN), 210_000);
  assert.equal(clampKdfIterations(10_000), 100_000);
  assert.equal(clampKdfIterations(210_000), 210_000);
  assert.equal(clampKdfIterations(5_000_000), 1_000_000);
});

test('Sync PIN envelope matches Base64/Base64URL lengths, round-trips UTF-8 masterKey, and rejects AAD/PIN mismatch', async () => {
  const accountId = 'user-uuid-1234-5678';
  const pin = '482915';
  const nextPin = '739164';

  const envelope = await createSyncKeyEnvelope({ accountId, pin, iterations: 100_000 });
  assert.equal(envelope.kdfAlgo, SYNC_PIN_KDF_ALGO);
  assert.equal(envelope.kdfIterations, 100_000);

  // salt: 16 bytes -> standard Base64 with padding (24 chars, no newlines)
  assert.equal(envelope.salt.length, 24);
  assert.equal(envelope.salt.endsWith('=='), true);
  assert.equal(base64ToBytes(envelope.salt).length, 16);

  // iv: 12 bytes -> standard Base64 without newlines (16 chars)
  assert.equal(envelope.iv.length, 16);
  assert.equal(base64ToBytes(envelope.iv).length, 12);

  // pinAuthHash: 32 bytes -> Base64URL without padding (43 chars)
  assert.match(envelope.pinAuthHash, /^[A-Za-z0-9_-]{43}$/);

  // wrappedKey: UTF-8 43-char masterKey + 16-byte GCM tag = 59 bytes -> 80 Base64 chars
  assert.equal(envelope.wrappedKey.length, 80);
  assert.equal(base64ToBytes(envelope.wrappedKey).length, 59);

  // Unwrap succeeds with matching accountId + PIN
  const masterKey = await unwrapSyncKey({
    accountId,
    pin,
    wrappedKey: envelope.wrappedKey,
    salt: envelope.salt,
    iv: envelope.iv,
    kdfIterations: envelope.kdfIterations,
  });
  assert.match(masterKey, /^[A-Za-z0-9_-]{43}$/);

  // AAD mismatch (different accountId) must reject
  await assert.rejects(
    () =>
      unwrapSyncKey({
        accountId: 'different-user-uuid',
        pin,
        wrappedKey: envelope.wrappedKey,
        salt: envelope.salt,
        iv: envelope.iv,
        kdfIterations: envelope.kdfIterations,
      }),
    'Unwrap must fail when accountId AAD does not match',
  );

  // Wrong PIN must reject
  await assert.rejects(
    () =>
      unwrapSyncKey({
        accountId,
        pin: '918274',
        wrappedKey: envelope.wrappedKey,
        salt: envelope.salt,
        iv: envelope.iv,
        kdfIterations: envelope.kdfIterations,
      }),
    'Unwrap must fail with wrong PIN',
  );

  // Re-wrap preserves the exact same masterKey under fresh salt/IV and 210,000 iterations
  const changePayload = await rewrapSyncKeyEnvelope({
    accountId,
    currentPin: pin,
    currentPinAuthHash: envelope.pinAuthHash,
    newPin: nextPin,
    wrappedKey: envelope.wrappedKey,
    salt: envelope.salt,
    iv: envelope.iv,
    kdfIterations: envelope.kdfIterations,
  });
  assert.equal(changePayload.kdfAlgo, SYNC_PIN_KDF_ALGO);
  assert.equal(changePayload.kdfIterations, 210_000);
  assert.notEqual(changePayload.salt, envelope.salt);
  assert.notEqual(changePayload.iv, envelope.iv);
  assert.notEqual(changePayload.newPinAuthHash, envelope.pinAuthHash);

  const unwrappedAfterChange = await unwrapSyncKey({
    accountId,
    pin: nextPin,
    wrappedKey: changePayload.wrappedKey,
    salt: changePayload.salt,
    iv: changePayload.iv,
    kdfIterations: changePayload.kdfIterations,
  });
  assert.equal(unwrappedAfterChange, masterKey);
});

test('deriveSyncPinKeys normalizes blank accountId to "default" and separates wrap vs verify domains', async () => {
  const saltBase64 = (await createSyncKeyEnvelope({ accountId: 'x', pin: '482915', iterations: 100_000 })).salt;
  const blankDerived = await deriveSyncPinKeys({ accountId: '   ', pin: '482915', saltBase64, iterations: 100_000 });
  const defaultDerived = await deriveSyncPinKeys({ accountId: 'default', pin: '482915', saltBase64, iterations: 100_000 });
  assert.equal(blankDerived.pinAuthHash, defaultDerived.pinAuthHash);
  assert.equal(new TextDecoder().decode(blankDerived.aad), 'sync_pin_v1:default');
  assert.equal(formatCooldown(65), '1m 05s');
  assert.equal(formatCooldown(3661), '1h 01m 01s');
});

test('POST /api/auth/sync-token enforces session & CSRF, mints short-lived oauth_access token for browser, and preserves offline_access', async () => {
  const env = makeEnv();
  await env.DB.exec(readFileSync('sql/01_core_schema.sql', 'utf8'));
  await env.DB.exec(readFileSync('sql/10_oauth_credential_bindings.sql', 'utf8'));
  await env.DB.exec(readFileSync('migrations/0014_first_party_native.sql', 'utf8'));
  await env.DB.exec(readFileSync('migrations/0017_browser_first_party.sql', 'utf8'));
  const seeded = await seedAccount(env, { username: 'syncpinuser', firstName: 'Sync', lastName: 'User' });
  const userId = seeded.data.user.id;

  // Unauthenticated request rejected
  const unauthRes = await worker.fetch(
    new Request('https://api.bansify.com/api/auth/sync-token', {
      method: 'POST',
      headers: { Origin: 'https://accounts.bansify.com' },
    }),
    env,
  );
  assert.equal(unauthRes.status, 401);

  // Evil origin rejected by CSRF guard
  const csrfRes = await seeded.jar.fetch(env, '/api/auth/sync-token', {
    method: 'POST',
    origin: 'https://evil.example',
  });
  assert.equal(csrfRes.status, 403);

  // Pre-seed Android browser grant with offline_access so we verify it is preserved
  await env.DB.prepare(
    `INSERT INTO app_authorizations (id, user_id, app_id, scopes, granted_at, last_used_at)
     VALUES ('grant-browser-1', ?, 'browser', '["profile","email","offline_access"]', ?, ?)`,
  )
    .bind(userId, new Date().toISOString(), new Date().toISOString())
    .run();

  const okRes = await seeded.jar.fetch(env, '/api/auth/sync-token', {
    method: 'POST',
    origin: 'https://accounts.bansify.com',
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('Cache-Control'), 'no-store');
  const payload = await okRes.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.client_id, 'browser');
  assert.equal(payload.account_id, userId);
  assert.equal(payload.expires_in, 300);
  assert.ok(typeof payload.access_token === 'string' && payload.access_token.split('.').length === 3);

  // Verify the minted token works against /api/oauth/userinfo and reports exact immutable sub & client_id
  const userinfoRes = await worker.fetch(
    new Request('https://api.bansify.com/api/oauth/userinfo', {
      headers: { Authorization: `Bearer ${payload.access_token}` },
    }),
    env,
  );
  assert.equal(userinfoRes.status, 200);
  const info = await userinfoRes.json();
  assert.equal(info.sub, userId);
  assert.equal(info.client_id, 'browser');

  // Verify offline_access remained in app_authorizations
  const grant = await env.DB.prepare("SELECT scopes FROM app_authorizations WHERE user_id = ? AND app_id = 'browser'")
    .bind(userId)
    .first();
  const scopes = JSON.parse(grant.scopes);
  assert.ok(scopes.includes('offline_access'));
  assert.ok(scopes.includes('profile'));
  assert.ok(scopes.includes('email'));
});
