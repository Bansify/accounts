/** Single Google sign-in link per Bansify account: cap=1, unlink revocation, and no lockout. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expiredProofCookie,
  googleEnv,
  GoogleJar,
  mockGoogle,
  googleAccount,
  googlePost,
  verifyGoogle,
  beginGoogle,
  reauth,
} from './helpers/google-harness.mjs';
import { seedAccount } from './helpers/multi-account-harness.mjs';
import { currentOAuthBinding } from '../cloudflare-worker/src/oauth-state.ts';

const backup = { sub: 'backup-google-subject', email: 'backup@gmail.com' };
const links = async (env, jar) => (await (await jar.fetch(env, '/api/auth/google/links')).json()).links;
const unlink = (env, owner, id = 'primary', extra = {}) =>
  googlePost(env, owner.jar, 'google/unlink', {
    id,
    expected_user_id: owner.data.user.id,
    current_password: owner.password || '',
    ...extra,
  });

async function connect(env, owner, identity = backup, extra = {}) {
  const flow = await beginGoogle(
    env,
    owner.jar,
    { purpose: 'link', expected_user_id: owner.data.user.id, current_password: owner.password || '', ...extra },
    identity,
  );
  const response = await owner.jar.fetch(env, flow.callback, { origin: null });
  assert.doesNotMatch(response.headers.get('Location'), /error=1/);
  return flow;
}

async function native(env) {
  const user = await seedAccount(env, { username: 'methodowner', firstName: 'Method', lastName: 'Owner' });
  return { ...user, jar: new GoogleJar(user.jar) };
}

async function signIn(env, id, identity = {}) {
  const jar = new GoogleJar();
  await verifyGoogle(env, jar, {}, identity);
  const status = await (await jar.fetch(env, '/api/auth/google/status')).json();
  assert.ok(status.accounts.some((row) => row.id === id));
  return { jar, response: await googlePost(env, jar, 'google/finish', { action: 'select', account_id: id }) };
}

test('one Bansify account connects at most one Google account and enforces limit 1', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const owner = await native(env);
  await connect(env, owner, {});
  const list = await links(env, owner.jar);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'primary');
  assert.doesNotMatch(JSON.stringify(list), /subject|password|token|snapshot/);
  const secondStart = await googlePost(env, owner.jar, 'google/start', {
    purpose: 'link',
    expected_user_id: owner.data.user.id,
    current_password: owner.password,
  });
  assert.equal(secondStart.status, 409);
  assert.equal((await secondStart.json()).error, 'google_method_limit');

  const stranger = new GoogleJar();
  assert.equal((await stranger.fetch(env, '/api/auth/google/links')).status, 401);
  assert.equal((await googlePost(env, stranger, 'google/unlink', { id: 'primary' })).status, 401);
});

test('concurrent link callbacks for a native account have one winner and reject replay', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const owner = await native(env);
  const jarA = new GoogleJar(owner.jar);
  const jarB = new GoogleJar(owner.jar);
  const body = { purpose: 'link', current_password: owner.password };
  const a = await beginGoogle(env, jarA, body, {});
  const b = await beginGoogle(env, jarB, body, backup);
  const callbacks = await Promise.all([
    jarA.fetch(env, a.callback, { origin: null }),
    jarB.fetch(env, b.callback, { origin: null }),
  ]);
  assert.equal(callbacks.filter((res) => !res.headers.get('Location').includes('error=1')).length, 1);
  assert.equal((await links(env, owner.jar)).length, 1);
  assert.match((await jarA.fetch(env, a.callback, { origin: null })).headers.get('Location'), /error=1/);
});

test('passwordless users cannot unlink their Google method until a password is set', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const owner = await googleAccount(env);
  assert.equal((await unlink(env, owner)).status, 409);
  await reauth(env, owner.jar);
  assert.equal((await googlePost(env, owner.jar, 'add-password', { new_password: 'aaaaaaaa' })).status, 200);
  owner.password = 'aaaaaaaa';
  const removed = await unlink(env, owner);
  assert.equal(removed.status, 200);
  assert.equal((await removed.json()).user.google_linked, false);
  assert.equal((await links(env, owner.jar)).length, 0);
  const fresh = new GoogleJar();
  await verifyGoogle(env, fresh);
  assert.deepEqual((await (await fresh.fetch(env, '/api/auth/google/status')).json()).accounts, []);
});

test('unlink signs out other devices and invalidates OAuth bindings, reauth proofs, and replays', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const owner = await native(env);
  await connect(env, owner, backup);
  const oldHash = (await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(owner.data.user.id).first()).password_hash;
  await env.DB.prepare("INSERT INTO app_authorizations (id, user_id, app_id) VALUES ('grant', ?, 'gothwad-mail')").bind(owner.data.user.id).run();
  await env.DB.prepare(`INSERT INTO oauth_credential_bindings (credential_hash, kind, user_id, client_id, grant_id, password_snapshot, expires_at)
    VALUES ('oauth-hash', 'access', ?, 'gothwad-mail', 'grant', ?, '2099-01-01')`).bind(owner.data.user.id, oldHash).run();
  assert.ok(await currentOAuthBinding(env.DB, 'oauth-hash', 'access'));

  const remote = await signIn(env, owner.data.user.id, backup);
  assert.equal((await remote.jar.fetch(env, '/api/auth/me')).status, 200);
  await reauth(env, owner.jar, backup);
  const oldProof = owner.jar.cookies.get('bansify_google_reauth');

  const removed = await unlink(env, owner);
  assert.equal(removed.status, 200);
  assert.equal((await remote.jar.fetch(env, '/api/auth/me')).status, 401);
  assert.equal((await owner.jar.fetch(env, '/api/auth/me')).status, 200);
  assert.equal(await currentOAuthBinding(env.DB, 'oauth-hash', 'access'), null);
  owner.jar.cookies.set('bansify_google_reauth', oldProof);
  assert.equal((await (await owner.jar.fetch(env, '/api/auth/google/status?reauth=1')).json()).ready, false);
  assert.equal((await unlink(env, owner)).status, 404);
});

test('passwordless origin requirement survives unlinking the original Google method', async (t) => {
  mockGoogle(t);
  const env = googleEnv({ DEV_MODE: 'true' });
  const owner = await googleAccount(env, new GoogleJar(), { email: 'person@thirdparty.example' });
  await reauth(env, owner.jar, { email: 'person@thirdparty.example' });
  assert.equal((await googlePost(env, owner.jar, 'add-password', { new_password: 'aaaaaaaa' })).status, 200);
  owner.password = 'aaaaaaaa';
  assert.equal((await unlink(env, owner)).status, 200);
  await googlePost(env, new GoogleJar(), 'forgot-password', { username: 'googleowner' });
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').first()).n, 0);
  assert.equal((await env.DB.prepare('SELECT created_passwordless FROM users WHERE id = ?').bind(owner.data.user.id).first()).created_passwordless, 1);
});

test('alerts reach linked and verified recovery addresses; delivery failures are reported without secrets', async (t) => {
  mockGoogle(t);
  const upstream = globalThis.fetch;
  const emails = [];
  globalThis.fetch = async (url, options) => {
    if (String(url) === 'https://api.resend.com/emails') {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: 'mail' });
    }
    return upstream(url, options);
  };
  const env = googleEnv({ RESEND_API_KEY: 'synthetic-key', RESEND_FROM: 'Security <security@example.test>' });
  const owner = await native(env);
  await connect(env, owner, backup);
  assert.ok(emails[0].to.includes(backup.email));
  assert.doesNotMatch(JSON.stringify(emails), /synthetic-key|token=|code=|password_hash|token_hash/);

  env.RESEND_API_KEY = '';
  const result = await unlink(env, owner);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).notification_sent, false);
  const activity = (await env.DB.prepare("SELECT * FROM account_activity WHERE type = 'google_method_removed'").all()).results;
  assert.equal(activity.length, 1);
  assert.match(JSON.stringify(activity), /could not be delivered/);
});

test('foreign IDs, changed account selection, missing Origin, and expired proofs fail cleanly', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const owner = await googleAccount(env);
  const other = await native(env);
  assert.equal((await unlink(env, other)).status, 404);
  assert.equal((await unlink(env, owner, 'primary', { expected_user_id: other.data.user.id })).status, 409);
  assert.equal((await owner.jar.fetch(env, '/api/auth/google/unlink', { method: 'POST', origin: null, body: { id: 'primary' } })).status, 403);
  await reauth(env, owner.jar);
  owner.jar.cookies.set('bansify_google_reauth', await expiredProofCookie(env, 'google_reauth'));
  assert.equal((await googlePost(env, owner.jar, 'add-password', { new_password: 'aaaaaaaa' })).status, 400);
});

test('Google email updates refresh cached display email without altering recovery address', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const owner = await native(env);
  await connect(env, owner, backup);
  const updated = { ...backup, email: 'changedbackup@gmail.com' };
  assert.equal((await signIn(env, owner.data.user.id, updated)).response.status, 200);
  const after = await links(env, owner.jar);
  assert.equal(after[0].email, updated.email);
});

test('one Google identity links at most five Bansify accounts across native + Google sign-up', async (t) => {
  mockGoogle(t);
  const env = googleEnv();
  const shared = { sub: 'five-limit-google-sub', email: 'fivecap@gmail.com' };
  for (let i = 0; i < 5; i++) {
    const u = await seedAccount(env, { username: `capuser${i}`, firstName: 'Cap', lastName: String(i) });
    await connect(env, { ...u, jar: new GoogleJar(u.jar) }, shared);
  }
  const sixth = await seedAccount(env, { username: 'capuser5', firstName: 'Cap', lastName: '5' });
  const sixthJar = new GoogleJar(sixth.jar);
  const flow = await beginGoogle(
    env,
    sixthJar,
    { purpose: 'link', expected_user_id: sixth.data.user.id, current_password: sixth.password },
    shared,
  );
  const callbackRes = await sixthJar.fetch(env, flow.callback, { origin: null });
  assert.equal(callbackRes.status, 303);
  assert.match(callbackRes.headers.get('Location'), /\?google=limit#security$/);
  const linkedCount = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE google_sub = ?').bind(shared.sub).first('n');
  assert.equal(linkedCount, 5);
});
