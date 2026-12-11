/** Phase 1 D1 read/write efficiency regression checks using real SQLite execution stats. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSlotCredentials } from '../cloudflare-worker/src/cookies.ts';
import { getDb } from '../cloudflare-worker/src/db.ts';
import { getNativeDb } from '../cloudflare-worker/src/native-db.ts';
import { rotateSessionRefreshToken } from '../cloudflare-worker/src/sessions.ts';
import { readEdgeMeCache, writeEdgeMeCache } from '../cloudflare-worker/src/edge-cache.ts';
import { createLocalD1 } from '../tools/local-d1.mjs';
import { makeEnv, seedAccount } from './helpers/multi-account-harness.mjs';

test('bootstrapped DB executes zero write statements on subsequent cold starts', async () => {
  const db = createLocalD1(':memory:');
  try {
    const env = makeEnv({ DB: db });
    await getDb(env);
    await getNativeDb(env);

    // Simulate a fresh Worker isolate by proxying the same underlying DB without WeakMap hit.
    let writes = 0;
    const coldProxy = new Proxy(db, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql) => {
            if (/^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b/i.test(sql)) writes++;
            return target.prepare(sql);
          };
        }
        if (prop === 'batch') {
          return async (stmts) => {
            writes += stmts.length;
            return target.batch(stmts);
          };
        }
        const v = Reflect.get(target, prop);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
    const coldEnv = makeEnv({ DB: coldProxy });
    await getDb(coldEnv);
    await getNativeDb(coldEnv);
    assert.equal(writes, 0, 'Cold-start DB checks must execute zero D1 writes once initialized');
  } finally {
    db.close();
  }
});

test('refresh rotation updates existing session row cleanly in 1 row without leaking refresh rows', async () => {
  const env = makeEnv();
  try {
    const seeded = await seedAccount(env, { username: 'pruneuser', firstName: 'Prune', lastName: 'User' });
    const slotCreds = decodeSlotCredentials(seeded.jar.cookies.get('bansify_sess_a'));
    assert.ok(slotCreds?.refreshToken);

    const userId = seeded.data.user.id;
    const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions WHERE user_id = ?').bind(userId).first();
    assert.equal(before.n, 1);

    const rotated = await rotateSessionRefreshToken(env.DB, env, slotCreds.refreshToken, slotCreds.sessionId);
    assert.ok(rotated);

    const after = await env.DB.prepare('SELECT COUNT(*) AS n FROM user_sessions WHERE user_id = ?').bind(userId).first();
    assert.equal(after.n, 1, 'Session refresh rotation must reuse the single user_sessions row');
  } finally {
    env.DB.close();
  }
});

test('edge cache caches sibling-origin /auth/me bursts while bypassing settings hub origin', async () => {
  const store = new Map();
  const prevCaches = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) { return store.get(req.url)?.clone(); },
      async put(req, res) { store.set(req.url, res.clone()); },
    },
  };
  try {
    const env = makeEnv();
    const url = new URL('https://api.bansify.com/api/auth/me');
    const cookie = 'gothwad_active=a; gothwad_accounts=v1.dummy';

    const siblingReq = new Request(url, { headers: { Cookie: cookie, Origin: 'https://mail.bansify.com' } });
    await writeEdgeMeCache(siblingReq, url, new Response('{"ok":true}', { status: 200 }), env);
    const siblingHit = await readEdgeMeCache(siblingReq, url, env);
    assert.ok(siblingHit, 'Sibling ecosystem origin must hit edge cache');

    const hubReq = new Request(url, { headers: { Cookie: cookie, Origin: env.AUTH_HUB_URL } });
    await writeEdgeMeCache(hubReq, url, new Response('{"ok":true}', { status: 200 }), env);
    assert.equal(await readEdgeMeCache(hubReq, url, env), null, 'Settings hub origin must bypass edge cache');
  } finally {
    globalThis.caches = prevCaches;
  }
});
