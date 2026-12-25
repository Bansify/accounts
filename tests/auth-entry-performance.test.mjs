/** Entry pages must remain lightweight without changing security/session discovery. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('entry screens do not block rendering on external fonts or replay a full-screen fade', () => {
  const html = read('index.html');
  if (/fonts\.googleapis\.com/.test(html)) {
    assert.match(html, /display=swap/);
  }
  for (const page of ['signin', 'signup']) {
    assert.doesNotMatch(read(`src/styles/${page}.css`), /animation:|@keyframes/);
  }
});

test('entry pages use separate code-split lazy Vite chunks, keeping auth route bundles small', () => {
  const app = read('src/App.tsx');
  assert.match(app, /lazy\(\(\) =>\s*import\('\.\/pages\/SigninPage\.tsx'\)/);
  assert.match(app, /lazy\(\(\) =>\s*import\('\.\/pages\/SignupPage\.tsx'\)/);
  assert.match(app, /lazy\(\(\) =>\s*import\('\.\/pages\/GoogleAuthPage\.tsx'\)/);

  const assetsDir = new URL('../dist/assets', import.meta.url);
  assert.ok(existsSync(assetsDir), 'Run npm run build before running performance budget checks');
  const assets = readdirSync(assetsDir);
  for (const prefix of ['SigninPage-', 'SignupPage-', 'GoogleAuthPage-']) {
    const file = assets.find((name) => name.startsWith(prefix) && name.endsWith('.js'));
    assert.ok(file, `Expected lazy Vite chunk starting with ${prefix} in dist/assets/`);
    const bundle = readFileSync(new URL(`../dist/assets/${file}`, import.meta.url), 'utf8');
    assert.ok(Buffer.byteLength(bundle) < 40_000, `Keep ${prefix} chunk below 40 KB uncompressed`);
    assert.ok(gzipSync(bundle).length < 15_000, `Keep ${prefix} chunk below 15 KB gzipped`);
  }
});

test('bundling preserves session checks and native URL/context navigation', () => {
  for (const page of ['SigninPage', 'SignupPage']) {
    assert.match(read(`src/pages/${page}.tsx`), /redirectIfAuthed\(/);
  }
  const layout = read('src/components/AuthLayout.tsx');
  assert.match(layout, /to=\{signinHref\}/);
  assert.match(layout, /to=\{signupHref\}/);
  const api = read('src/lib/api.ts');
  assert.match(api, /credentials: 'include'/);
  assert.match(read('src/lib/common.ts'), /carryQueryToAuthHref/);
});
