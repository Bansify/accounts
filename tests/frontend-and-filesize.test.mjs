/**
 * =============================================================================
 * PERMANENT HYGIENE & REGRESSION SUITE:
 *   1. Repo-Wide File-Size Ceiling Rule (<= 500 target, 800 hard ceiling)
 *   2. Static & Dynamic Import/Export Link Verification (`src/**` & `public/widget/**`)
 *   3. Modular CSS Cascade (`src/styles/**`) & Cloudflare Pages `_headers` Gate
 *   4. `/me` Reload Boot, Cookie Data Export & Password-Reset Token Regression
 * =============================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { BrowserJar, makeEnv, seedAccount } from './helpers/multi-account-harness.mjs';

const REPO_ROOT = resolve('.');
const IGNORED_DIRS = new Set(['.git', 'node_modules', '.wrangler', 'dist', 'coverage']);
const TEXT_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.html', '.css', '.sql', '.md', '.json', '.toml', '.yml', '.yaml',
]);
const TARGET_MAX_LINES = 500;
const HARD_MAX_LINES = 800;

function walkRepoFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (IGNORED_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkRepoFiles(full, out);
    } else if (TEXT_EXTENSIONS.has(extname(name).toLowerCase()) || name === '_headers') {
      out.push(full);
    }
  }
  return out;
}

function stripJsComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function resolveImportTarget(fromFile, specifier) {
  const clean = specifier.split('?')[0].split('#')[0];
  if (clean.startsWith('/')) {
    const inPublic = resolve(REPO_ROOT, 'public', clean.slice(1));
    return existsSync(inPublic) ? inPublic : resolve(REPO_ROOT, clean.slice(1));
  }
  return resolve(dirname(fromFile), clean);
}

function collectModuleExports(filePath, visited = new Set()) {
  if (visited.has(filePath) || !existsSync(filePath)) return new Set();
  visited.add(filePath);
  const src = stripJsComments(readFileSync(filePath, 'utf8'));
  const exports = new Set();

  for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|class|const|let|var|type|interface)\s+([A-Za-z0-9_$]+)/g)) {
    exports.add(m[1]);
  }
  if (/\bexport\s+default\b/.test(src)) exports.add('default');
  for (const m of src.matchAll(/\bexport\s+(?:type\s+)?\{([^}]+)\}(?:\s*from\s*['"]([^'"]+)['"])?/g)) {
    for (const item of m[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      const parts = item.replace(/^type\s+/, '').split(/\s+as\s+/).map((p) => p.trim());
      exports.add(parts[parts.length - 1]);
    }
  }
  for (const m of src.matchAll(/\bexport\s*\*\s*from\s*['"]([^'"]+)['"]/g)) {
    const target = resolveImportTarget(filePath, m[1]);
    for (const sub of collectModuleExports(target, visited)) exports.add(sub);
  }
  return exports;
}

test('Rule #8 File-Size Gate: every code, style, SQL, test, and doc file in the repository stays <= 500 lines (and strictly <= 800)', () => {
  const allFiles = walkRepoFiles(REPO_ROOT);
  assert.ok(allFiles.length >= 60, `Expected full repo scan (>= 60 files), scanned ${allFiles.length}`);

  const overHardLimit = [];
  const overTargetLimit = [];

  for (const fullPath of allFiles) {
    const rel = relative(REPO_ROOT, fullPath);
    if (rel === 'package-lock.json' || rel.endsWith('/package-lock.json')) continue;
    const lineCount = readFileSync(fullPath, 'utf8').split('\n').length;
    if (lineCount > HARD_MAX_LINES) {
      overHardLimit.push(`${rel} (${lineCount} lines > ${HARD_MAX_LINES})`);
    } else if (lineCount > TARGET_MAX_LINES) {
      overTargetLimit.push(`${rel} (${lineCount} lines > ${TARGET_MAX_LINES})`);
    }
  }

  assert.deepEqual(overHardLimit, [], `Files exceeding hard 800-line ceiling:\n  ${overHardLimit.join('\n  ')}`);
  assert.deepEqual(overTargetLimit, [], `Files exceeding target 500-line limit:\n  ${overTargetLimit.join('\n  ')}`);
});

test('Frontend Module Link Verifier: every relative import across src/** and public/widget/** resolves with valid exports', () => {
  const entryHtml = join(REPO_ROOT, 'index.html');
  const html = readFileSync(entryHtml, 'utf8');
  for (const m of html.matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>/gi)) {
    const target = resolveImportTarget(entryHtml, m[1]);
    assert.equal(existsSync(target), true, `Missing module script ${m[1]} in index.html`);
  }

  const codeFiles = [
    ...walkRepoFiles(join(REPO_ROOT, 'src')).filter((f) => /\.(?:ts|tsx|js|mjs)$/.test(f)),
    ...walkRepoFiles(join(REPO_ROOT, 'public', 'widget')).filter((f) => /\.(?:js|mjs)$/.test(f)),
  ];
  assert.ok(codeFiles.length >= 30, `Expected full Vite/React tree, found ${codeFiles.length} modules`);

  for (const codeFile of codeFiles) {
    const src = stripJsComments(readFileSync(codeFile, 'utf8'));
    const relFile = relative(REPO_ROOT, codeFile);

    for (const m of src.matchAll(/\bimport\s+(type\s+)?(?:([^'"\n;]+?\s+from\s+))?['"]([^'"]+)['"]/g)) {
      const clause = (m[2] || '').replace(/\s+from\s*$/, '').trim();
      const spec = m[3];
      if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('/')) continue;
      const target = resolveImportTarget(codeFile, spec);
      assert.equal(existsSync(target), true, `Broken import "${spec}" in ${relFile}`);
      if (target.endsWith('.css') || target.endsWith('.json')) continue;

      const exportedNames = collectModuleExports(target);
      const namedMatch = clause.match(/\{([^}]+)\}/);
      if (namedMatch) {
        for (const rawSym of namedMatch[1].split(',').map((s) => s.trim()).filter(Boolean)) {
          const importedName = rawSym.replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
          assert.equal(
            exportedNames.has(importedName),
            true,
            `Import mismatch: "${relFile}" imports { ${importedName} } from "${spec}", which exports [${[...exportedNames].join(', ')}]`,
          );
        }
      }
      const beforeBrace = clause.split('{')[0].replace(/,$/, '').trim();
      if (beforeBrace && !beforeBrace.startsWith('*') && !m[1]) {
        assert.equal(exportedNames.has('default'), true, `"${relFile}" default-imports from "${spec}" with no default export`);
      }
    }

    for (const m of src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1];
      if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('/')) continue;
      assert.equal(existsSync(resolveImportTarget(codeFile, spec)), true, `Broken dynamic import("${spec}") in ${relFile}`);
    }
  }
});

test('CSS & Cloudflare Pages _headers Gate: balanced braces, valid @imports, and must-revalidate headers', () => {
  const cssFiles = walkRepoFiles(join(REPO_ROOT, 'src', 'styles')).filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length >= 17, `Expected modular CSS suite, found ${cssFiles.length}`);

  for (const cssFile of cssFiles) {
    const raw = readFileSync(cssFile, 'utf8');
    const stripped = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/"(?:\\.|[^"\\])*"/g, '""')
      .replace(/'(?:\\.|[^'\\])*'/g, "''");
    let depth = 0;
    for (const ch of stripped) {
      if (ch === '{') depth++;
      if (ch === '}') depth--;
      assert.ok(depth >= 0, `Negative CSS brace depth in ${relative(REPO_ROOT, cssFile)}`);
    }
    assert.equal(depth, 0, `Unbalanced CSS braces (${depth}) in ${relative(REPO_ROOT, cssFile)}`);

    for (const m of raw.matchAll(/@import\s+['"]([^'"]+)['"]/g)) {
      const target = resolveImportTarget(cssFile, m[1]);
      assert.equal(existsSync(target), true, `Missing @import "${m[1]}" in ${relative(REPO_ROOT, cssFile)}`);
    }
  }

  const headersFile = readFileSync(join(REPO_ROOT, 'public', '_headers'), 'utf8');
  assert.match(headersFile, /must-revalidate/, 'public/_headers must enforce must-revalidate against stale HTML/SW');
  assert.match(headersFile, /\/assets\/\*/);
  assert.match(headersFile, /\/widget\/\*/);
});

test('Dashboard Reload, Cookie Export & Password-Reset Token Regression: zero-storage cookies work end-to-end', async () => {
  const env = makeEnv({ DEV_MODE: 'true' });
  const seeded = await seedAccount(env, { username: 'reloadcheck', firstName: 'Reload', lastName: 'Verified' });
  await env.DB.prepare('UPDATE profiles SET recovery_email_verified = 1 WHERE id = ?').bind(seeded.data.user.id).run();

  const browser = new BrowserJar();
  const signin = await browser.fetch(env, '/api/auth/signin', {
    method: 'POST',
    origin: 'https://accounts.bansify.com',
    body: { identifier: 'reloadcheck', password: 'StrongPassword!123', remember: true },
  });
  assert.equal(signin.status, 200);

  for (let reload = 1; reload <= 3; reload++) {
    const meRes = await browser.fetch(env, '/api/auth/me', { origin: 'https://accounts.bansify.com' });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.authenticated, true);
    assert.equal(meJson.user.username, 'reloadcheck');
  }

  const exportRes = await browser.fetch(env, '/api/auth/export', { method: 'GET', origin: 'https://accounts.bansify.com' });
  assert.equal(exportRes.status, 200);
  const exported = await exportRes.json();
  assert.equal(exported.export, 'bansify-accounts');
  assert.equal(exported.profile.username, 'reloadcheck');

  const forgotRes = await browser.fetch(env, '/api/auth/forgot-password', {
    method: 'POST',
    origin: 'https://accounts.bansify.com',
    body: { username: 'reloadcheck' },
  });
  assert.equal(forgotRes.status, 200);
  const forgotJson = await forgotRes.json();
  const resetToken = new URL(forgotJson.dev_reset_link.replace('#', '?')).searchParams.get('access_token');
  assert.ok(resetToken, 'Expected one-time recovery token in DEV_MODE');

  const resetBrowser = new BrowserJar();
  const resetRes = await resetBrowser.fetch(env, '/api/auth/reset-password', {
    method: 'POST',
    origin: 'https://accounts.bansify.com',
    headers: { Authorization: `Bearer ${resetToken}` },
    body: { password: 'UpdatedStrongPassword!456' },
  });
  assert.equal(resetRes.status, 200);
  assert.equal((await resetRes.json()).ok, true);
});

test('Real V8 Runtime & Vite Dist Verification: src/lib/session.ts, api.ts & dist/ build work cleanly', async (t) => {
  const env = makeEnv();
  await seedAccount(env, { username: 'v8boot', firstName: 'Pawan', lastName: 'V8Boot' });
  const browser = new BrowserJar();
  await browser.fetch(env, '/api/auth/signin', {
    method: 'POST',
    origin: 'https://accounts.bansify.com',
    body: { identifier: 'v8boot', password: 'StrongPassword!123', remember: true },
  });

  const prevFetch = globalThis.fetch;
  const prevLocation = globalThis.location;
  t.after(() => {
    globalThis.fetch = prevFetch;
    if (prevLocation === undefined) delete globalThis.location;
    else globalThis.location = prevLocation;
  });
  globalThis.location = { pathname: '/u/0/me', search: '' };
  globalThis.fetch = async (input, init = {}) => {
    const path = String(input).startsWith('http') ? new URL(String(input)).pathname + new URL(String(input)).search : String(input);
    return browser.fetch(env, path, { method: init.method || 'GET', headers: { ...(init.headers || {}) }, origin: 'https://accounts.bansify.com' });
  };

  const sessionMod = await import('../src/lib/session.ts');
  const apiMod = await import('../src/lib/api.ts');
  const session = await sessionMod.getSession();
  assert.equal(session.authenticated, true);
  assert.equal(session.user.username, 'v8boot');
  const exp = await apiMod.api.get('/auth/export');
  assert.equal(exp.ok, true);
  assert.equal(exp.data.profile.username, 'v8boot');
  assert.deepEqual(apiMod.getTokens(), {});

  assert.equal(existsSync(join(REPO_ROOT, 'dist', 'index.html')), true, 'Vite build dist/index.html must exist');
});

test('Rule #0 Gate: 100% Pure English across all UI, code, CSS, SQL, configs, and Markdown docs (zero Hindi/Hinglish)', () => {
  const disallowed = new RegExp(
    '[\\u0900-\\u097F]|\\b(' +
      'hai|hain|hota|hoti|hote|karo|karein|karke|karna|karta|karti|karte|' +
      'sakta|sakte|sakti|sako|chahiye|nahi|mat|sirf|aur|mein|bhi|jab|toh|agar|warna|' +
      'kyunki|isliye|taaki|jaise|jaisa|jaisi|wala|wale|wali|apna|apni|apne|' +
      'aap|aapka|aapki|aapke|tum|tumhara|hum|hamara|yeh|woh|saara|saare|saari|' +
      'pehle|baad|abhi|turant|hamesha|kabhi|bilkul|asli|naya|naye|nayi|purana|purane|purani|' +
      'chhota|chhoti|alag|dikhta|dikhti|dikhte|dikhao|kholo|jaata|jaati|jaate|jayega|jaayegi|' +
      'lagta|lagti|lagte|rakho|rakhna|banta|banti|waghera|khud|tareeke|bhasha|asaan|' +
      'zaroori|zaroorat|bina|upar|neeche|andar|bahar|yahan|wahan|kaise|kya|kyun|kaunsa|' +
      'poora|poori|poore|seedha|seedhe|lagao|lagana|chalao|chalana|bhejo|bhejna|badlo|dekho|padho|samjho' +
      ')\\b',
    'i',
  );

  const violations = [];
  for (const absPath of walkRepoFiles(REPO_ROOT)) {
    const relPath = relative(REPO_ROOT, absPath);
    if (relPath === 'tests/frontend-and-filesize.test.mjs') continue;
    if (!/\.(?:html|js|mjs|ts|tsx|css|sql|toml|md|json)$/i.test(relPath)) continue;

    const lines = readFileSync(absPath, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      const m = line.match(disallowed);
      if (m) violations.push(`${relPath}:${idx + 1} matched "${m[0]}": ${line.trim().slice(0, 90)}`);
    });
  }

  assert.deepEqual(violations, [], `Found non-English / Hinglish text in repository files:\n${violations.join('\n')}`);
});

test('documentation links resolve after consolidation instead of pointing to deleted files', () => {
  const broken = [];
  for (const file of walkRepoFiles(REPO_ROOT).filter((f) => extname(f) === '.md')) {
    const source = readFileSync(file, 'utf8');
    for (const [, target] of source.matchAll(/\]\(([^\s)]+)\)/g)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) continue;
      const localPath = target.split(/[?#]/)[0];
      if (localPath && !existsSync(resolve(dirname(file), decodeURIComponent(localPath)))) {
        broken.push(`${relative(REPO_ROOT, file)}: ${target}`);
      }
    }
  }
  assert.deepEqual(broken, [], 'Local documentation links must have an existing target');
});
