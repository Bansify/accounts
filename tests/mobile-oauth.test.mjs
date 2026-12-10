import test from 'node:test';
import assert from 'node:assert/strict';
import { BrowserJar, seedAccount } from './helpers/multi-account-harness.mjs';
import { sha256Hex } from '../cloudflare-worker/src/crypto.ts';
import { nativeFixture, nativeTokens, nativeRequest, nativeRefresh, nativeCode, nativeToken, accountsClient,
  callback, nativeVerifier } from './helpers/native-oauth-harness.mjs';
const sample = 'gothwad-accounts-sample-alpha';
const revoke = (f, bearer, refresh, client = accountsClient) => nativeRequest(f, '/oauth/revoke', bearer, {
  method: 'POST', body: new URLSearchParams({ client_id: client, token: refresh, token_type_hint: 'refresh_token' }),
});

test('native form revoke invalidates live access, refresh and pending code atomically; cross-user/client cannot revoke', async () => {
  const f = await nativeFixture();
  try {
    const own = await nativeTokens(f);
    const other = await seedAccount(f.env, { username: 'othernative', firstName: 'Other', lastName: 'Native' });
    const otherTokens = await nativeTokens(f, { owner: other });
    const sampleTokens = await nativeTokens(f, { client: sample, scope: 'profile email offline_access' });
    for (const [refresh, client] of [[otherTokens.refresh_token, accountsClient], [sampleTokens.refresh_token, sample], [sampleTokens.refresh_token, accountsClient]]) {
      const r = await revoke(f, own.access_token, refresh, client);
      assert.equal(r.status, 400);
      assert.deepEqual(await r.json(), { error: 'invalid_grant' });
    }
    assert.equal((await nativeRequest(f, '/oauth/userinfo', otherTokens.access_token)).status, 200);
    const pending = await nativeCode(f);
    const removed = await revoke(f, own.access_token, own.refresh_token);
    assert.equal(removed.status, 200, await removed.clone().text());
    assert.equal((await nativeRequest(f, '/oauth/userinfo', own.access_token)).status, 401);
    const refreshed = await nativeRefresh(f, own.refresh_token);
    assert.equal(refreshed.status, 400);
    assert.equal((await refreshed.json()).error, 'invalid_grant');
    assert.equal((await nativeToken(f, { grant_type: 'authorization_code', client_id: accountsClient,
      code: pending, code_verifier: nativeVerifier, redirect_uri: callback(accountsClient) })).status, 400);
    assert.equal((await nativeRequest(f, '/oauth/userinfo', otherTokens.access_token)).status, 200);
    assert.equal((await nativeRequest(f, '/oauth/userinfo', sampleTokens.access_token)).status, 200);
  } finally { f.env.DB.close(); }
});

test('native revoke rejects rotated/reused refresh; refresh racing revoke cannot leave a surviving grant', async () => {
  const f = await nativeFixture();
  try {
    const own = await nativeTokens(f);
    const rotate = await nativeRefresh(f, own.refresh_token);
    assert.equal(rotate.status, 200);
    const rotated = await rotate.json();
    const reused = await revoke(f, rotated.access_token, own.refresh_token);
    assert.equal(reused.status, 400);
    assert.deepEqual(await reused.json(), { error: 'invalid_grant' });
    const results = await Promise.all([
      revoke(f, rotated.access_token, rotated.refresh_token), nativeRefresh(f, rotated.refresh_token),
    ]);
    assert.ok(results.some(r => r.status === 200));
    // Either refresh won (old refresh now invalid), or revoke won (whole grant invalid).
    if (results[0].status === 200) {
      assert.equal((await nativeRefresh(f, rotated.refresh_token)).status, 400);
      if (results[1].status === 200) {
        const replacement = await results[1].json();
        assert.equal((await nativeRefresh(f, replacement.refresh_token)).status, 400);
      }
      assert.equal((await nativeRequest(f, '/oauth/userinfo', rotated.access_token)).status, 401);
    } else {
      assert.equal(results[0].status, 400);
      const replacement = await results[1].json();
      assert.equal((await revoke(f, replacement.access_token, replacement.refresh_token)).status, 200);
    }
  } finally { f.env.DB.close(); }
});

test('native revocation rolls back all credential state when a grant deletion fails', async () => {
  const f = await nativeFixture();
  try {
    const own = await nativeTokens(f);
    await f.env.DB.exec(`CREATE TRIGGER synthetic_revoke_failure BEFORE DELETE ON app_authorizations
      BEGIN SELECT RAISE(ABORT, 'synthetic revocation failure'); END;`);
    assert.equal((await revoke(f, own.access_token, own.refresh_token)).status, 503);
    assert.equal((await nativeRequest(f, '/oauth/userinfo', own.access_token)).status, 200);
    const row = await f.env.DB.prepare('SELECT revoked FROM oauth_refresh_tokens WHERE token_hash = ?').bind(await sha256Hex(own.refresh_token)).first();
    assert.equal(row.revoked, 0);
    await f.env.DB.exec('DROP TRIGGER synthetic_revoke_failure');
    assert.equal((await revoke(f, own.access_token, own.refresh_token)).status, 200);
  } finally { f.env.DB.close(); }
});
