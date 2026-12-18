/** The pre-chooser frontend must not be reused with the explicit-choice API. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { googleEnv, GoogleJar, mockGoogle, beginGoogle } from './helpers/google-harness.mjs';

const read = (file) => readFileSync(file, 'utf8');

test('Google callback uses a fresh UI URL and preserves no-store on success/failure', async (t) => {
  mockGoogle(t); const env = googleEnv(), jar = new GoogleJar();
  const flow = await beginGoogle(env, jar);
  const success = await jar.fetch(env, flow.callback, { origin: null });
  const target = new URL(success.headers.get('Location'));
  assert.equal(target.origin, env.AUTH_HUB_URL);
  assert.equal(target.pathname, '/signin/google/');
  assert.equal(target.searchParams.get('ui'), 'accounts-v2');
  assert.match(success.headers.get('Cache-Control'), /no-store/);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions').first()).n, 0);
  const replay = await jar.fetch(env, flow.callback, { origin: null });
  const failure = new URL(replay.headers.get('Location'));
  assert.equal(failure.searchParams.get('ui'), 'accounts-v2');
  assert.equal(failure.searchParams.get('error'), '1');
  assert.match(replay.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual([...target.searchParams.keys()], ['ui'], 'No credentials or provider codes in the UI URL');
});

test('Google SPA uses content-hashed code, no-store headers, and explicit chooser without auto-login', () => {
  assert.ok(existsSync('dist/index.html'), 'Expected Vite build output dist/index.html');
  const indexHtml = read('dist/index.html');
  assert.match(indexHtml, /<script type="module"[^>]+src="\/assets\/index-[^"]+\.js"/);
  const assets = readdirSync('dist/assets');
  const googleChunk = assets.find((name) => name.startsWith('GoogleAuthPage-') && name.endsWith('.js'));
  assert.ok(googleChunk, 'Expected dedicated content-hashed GoogleAuthPage chunk');
  assert.match(read('public/_headers'), /\/signin\/google\/\*\n  Cache-Control: no-store/);
  assert.match(read('src/lib/googleAuth.ts'), /cache: 'no-store'/);
  const googlePage = read('src/pages/GoogleAuthPage.tsx');
  assert.doesNotMatch(googlePage, /Signing in as|return finish\(\)/);
  assert.match(googlePage, /id="google-chooser"/);
  assert.match(googlePage, /id="google-onboarding"/);
});
