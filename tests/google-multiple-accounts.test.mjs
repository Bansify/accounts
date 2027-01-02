/** Multiple Bansify accounts per verified Google subject, with 1 Google link per Bansify account. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expiredProofCookie, googleEnv, GoogleJar, mockGoogle, googleAccount, googlePost, verifyGoogle, reauth, onboarding } from './helpers/google-harness.mjs';

const status = async (env, jar) => (await jar.fetch(env, '/api/auth/google/status')).json();
const select = (env, jar, id) => googlePost(env, jar, 'google/finish', { action: 'select', account_id: id });
async function createSecond(env, username = 'googlesecond') {
  const jar = new GoogleJar(); await verifyGoogle(env, jar);
  const response = await googlePost(env, jar, 'google/finish', onboarding(username));
  assert.equal(response.status, 200);
  return { jar, data: await response.json() };
}

test('one and then two existing accounts are listed without a session until the user explicitly chooses', async t => {
  mockGoogle(t); const env = googleEnv(); const first = await googleAccount(env);
  const visitor = new GoogleJar(); await verifyGoogle(env, visitor);
  const before = (await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions').first()).n;
  const one = await status(env, visitor);
  assert.equal(one.new_user, false);
  assert.deepEqual(one.accounts.map(a => a.id), [first.data.user.id]);
  assert.equal((await googlePost(env, visitor, 'google/finish')).status, 400);
  assert.equal((await visitor.fetch(env, '/api/auth/me')).status, 401);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions').first()).n, before);
  const second = await createSecond(env);
  const two = await status(env, visitor);
  assert.deepEqual(new Set(two.accounts.map(a => a.id)), new Set([first.data.user.id, second.data.user.id]));
  assert.doesNotMatch(JSON.stringify(two), /password_hash|token_hash|recovery_email|session_id|subject/);
  assert.equal((await select(env, visitor, second.data.user.id)).status, 200);
  assert.equal((await (await visitor.fetch(env, '/api/auth/me')).json()).user.id, second.data.user.id);
  assert.equal((await select(env, visitor, first.data.user.id)).status, 401, 'One proof cannot sign into multiple accounts');
  await verifyGoogle(env, visitor);
  assert.equal((await (await select(env, visitor, first.data.user.id)).json()).user.id, first.data.user.id);
});

test('foreign subjects, matching emails and expired proofs cannot select another identity’s accounts', async t => {
  mockGoogle(t); const env = googleEnv(); const first = await googleAccount(env);
  const stranger = new GoogleJar();
  assert.equal((await stranger.fetch(env, '/api/auth/google/status')).status, 401);
  await verifyGoogle(env, stranger, {}, { sub: 'different-google-subject' });
  assert.deepEqual((await status(env, stranger)).accounts, []);
  assert.equal((await select(env, stranger, first.data.user.id)).status, 400);
  assert.equal((await stranger.fetch(env, '/api/auth/me')).status, 401);
  const visitor = new GoogleJar(); await verifyGoogle(env, visitor, {}, { email: 'changed@gmail.com' });
  assert.equal((await status(env, visitor)).accounts[0].id, first.data.user.id);
  visitor.cookies.set('bansify_google_pending', await expiredProofCookie(env, 'google_pending'));
  assert.equal((await select(env, visitor, first.data.user.id)).status, 401);
});

test('one browser-bound proof has one creation winner even though a subject may own multiple accounts', async t => {
  mockGoogle(t); const env = googleEnv(); const jar = new GoogleJar(); await verifyGoogle(env, jar);
  const results = await Promise.all(['racefirst', 'racesecond'].map(username =>
    googlePost(env, jar, 'google/finish', onboarding(username))));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 1);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM profiles').first()).n, 1);
});

test('simultaneous account selections consume only one proof and issue only one session', async t => {
  mockGoogle(t); const env = googleEnv(); const first = await googleAccount(env), second = await createSecond(env);
  const jar = new GoogleJar(); await verifyGoogle(env, jar);
  const before = (await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions').first()).n;
  const results = await Promise.all([first.data.user.id, second.data.user.id].map(id => select(env, jar, id)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401]);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions').first()).n, before + 1);
});

test('shared Google does not share security reauthentication proofs or account deletion', async t => {
  mockGoogle(t); const env = googleEnv();
  const first = await googleAccount(env), second = await createSecond(env);
  const plain = new GoogleJar(); await verifyGoogle(env, plain);
  assert.equal((await select(env, plain, second.data.user.id)).status, 200);
  await reauth(env, second.jar);
  const stolen = second.jar.cookies.get('bansify_google_reauth');
  first.jar.cookies.set('bansify_google_reauth', stolen);
  assert.equal((await googlePost(env, first.jar, 'add-password', { new_password: 'aaaaaaaa' })).status, 400);
  assert.equal((await googlePost(env, second.jar, 'delete-account')).status, 200);
  await verifyGoogle(env, plain);
  assert.deepEqual((await status(env, plain)).accounts.map(a => a.id), [first.data.user.id]);
});

test('add-mode keeps separate browser slots and the five-per-Google maximum rejects a sixth creation', async t => {
  mockGoogle(t); const env = googleEnv(); const first = await googleAccount(env), second = await createSecond(env);
  const jar = first.jar;
  await verifyGoogle(env, jar, { add: true });
  assert.equal((await select(env, jar, second.data.user.id)).status, 200);
  assert.equal((await (await jar.fetch(env, '/api/auth/accounts')).json()).accounts.length, 2);
  for (let i = 2; i < 5; i++) {
    await verifyGoogle(env, jar, { add: true });
    assert.equal((await googlePost(env, jar, 'google/finish', onboarding(`googleslot${i}`))).status, 200);
  }
  await verifyGoogle(env, jar, { add: true });
  assert.equal((await googlePost(env, jar, 'google/finish', onboarding('googlesixth'))).status, 409);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 5);
  const selected = await select(env, jar, first.data.user.id);
  assert.equal(selected.status, 200, 'Existing signed-in account can be selected at capacity');
  assert.equal((await selected.json()).authuser, 0, 'Selecting an existing account preserves its public index');
  const listed = await (await jar.fetch(env, '/api/auth/accounts')).json();
  assert.equal(listed.accounts[0].username, first.data.user.username);
  assert.equal(listed.accounts[1].username, second.data.user.username);

  // Even from a fresh browser jar (0 local slots), the 6th account for the same Google identity is blocked.
  const freshJar = new GoogleJar();
  await verifyGoogle(env, freshJar);
  const freshStatus = await (await freshJar.fetch(env, '/api/auth/google/status')).json();
  assert.equal(freshStatus.max_accounts, 5);
  assert.equal(freshStatus.can_create_account, false);
  const sixthCreate = await googlePost(env, freshJar, 'google/finish', onboarding('googlesixthfresh'));
  assert.equal(sixthCreate.status, 409);
  assert.equal((await sixthCreate.json()).error, 'google_account_limit');
});

test('google status annotates avatar_url, signed_in and authuser per browser slot', async t => {
  mockGoogle(t);
  const env = googleEnv();
  const first = await googleAccount(env);
  const second = await createSecond(env);
  const third = await createSecond(env, 'googlethird');

  const avatarUrl = `https://accounts.bansify.com/api/avatars/${first.data.user.id}?v=1`;
  await env.DB.prepare('UPDATE profiles SET avatar_url = ? WHERE id = ?').bind(avatarUrl, first.data.user.id).run();

  // Browser jar has first (slot 0) and third (slot 1) signed in; second is not signed in here.
  const jar = first.jar;
  await verifyGoogle(env, jar, { add: true });
  assert.equal((await select(env, jar, third.data.user.id)).status, 200);
  await verifyGoogle(env, jar, { add: true });

  const data = await status(env, jar);
  const byId = new Map(data.accounts.map(a => [a.id, a]));
  assert.equal(byId.get(first.data.user.id).signed_in, true);
  assert.equal(byId.get(first.data.user.id).authuser, 0);
  assert.equal(byId.get(first.data.user.id).avatar_url, avatarUrl);
  assert.equal(byId.get(third.data.user.id).signed_in, true);
  assert.equal(byId.get(third.data.user.id).authuser, 1);
  assert.equal(byId.get(second.data.user.id).signed_in, false);
  assert.equal(byId.get(second.data.user.id).authuser, null);

  // A fresh browser sees all three as not signed in.
  const freshJar = new GoogleJar();
  await verifyGoogle(env, freshJar);
  const freshData = await status(env, freshJar);
  assert.equal(freshData.accounts.every(a => a.signed_in === false && a.authuser === null), true);
});

test('google chooser UI separates Signed in and Not signed in groups and disables Add new at limit', () => {
  const chooser = readFileSync('src/pages/google/GoogleChooserContent.tsx', 'utf8');
  const authCss = readFileSync('src/styles/auth.css', 'utf8');

  assert.match(chooser, /'Signed in'/);
  assert.match(chooser, /'Signed in on this browser'/);
  assert.match(chooser, /'Not signed in'/);
  assert.match(chooser, /'Tap to continue'/);
  assert.match(chooser, /id="google-add-new"/);
  assert.match(chooser, /disabled=\{!canCreate\}/);
  assert.match(chooser, /id="google-limit-note"/);
  assert.match(chooser, /Maximum \{maxPerGoogle\} Bansify Accounts can be linked to one Google account\./);
  assert.match(chooser, /className="google-chooser-avatar"/);
  assert.match(authCss, /\.google-chooser-avatar[\s\S]*?border-radius:\s*9999px/);
  assert.match(authCss, /\.google-chooser-avatar[\s\S]*?mask:\s*none/);
  assert.match(authCss, /\.google-limit-note/);
});

test('google status emits healed and rotated Set-Cookie headers from inspectBrowserAccounts', async t => {
  mockGoogle(t);
  const env = googleEnv();
  const first = await googleAccount(env);
  const jar = first.jar;

  // Drop the signed accounts index cookie so inspectBrowserAccounts must emit a replacement Set-Cookie.
  jar.cookies.delete('bansify_accounts');
  await verifyGoogle(env, jar, { add: true });

  const res = await jar.fetch(env, '/api/auth/google/status');
  assert.equal(res.status, 200);
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [res.headers.get('Set-Cookie') || ''];
  assert.equal(setCookies.some(c => c.startsWith('bansify_accounts=')), true, 'Expected healed bansify_accounts Set-Cookie');
  const data = await res.json();
  assert.equal(data.accounts[0].signed_in, true);
  assert.equal(data.accounts[0].authuser, 0);
});

