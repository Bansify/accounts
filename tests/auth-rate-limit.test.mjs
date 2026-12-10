import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare-worker/src/index.ts';
import { getDb } from '../cloudflare-worker/src/db.ts';
import {
  enforceAuthRateLimit,
  authRateLimitPolicy,
  resetAuthRateLimits,
} from '../cloudflare-worker/src/auth-rate-limit.ts';
import { makeEnv } from './helpers/multi-account-harness.mjs';

beforeEach(() => {
  resetAuthRateLimits();
});

function request(ip = '192.0.2.1', method = 'POST') {
  return new Request('https://api.bansify.com/api/auth/forgot-password', {
    method, headers: { 'CF-Connecting-IP': ip },
  });
}

test('in-memory and edge limiter has zero D1 queries and enforces exactly five winners concurrently', async () => {
  const env = makeEnv();
  const db = await getDb(env);
  let dbCalls = 0;
  const origPrepare = env.DB.prepare.bind(env.DB);
  env.DB.prepare = (sql) => {
    dbCalls += 1;
    return origPrepare(sql);
  };
  const now = 1_800_000_000_000;
  const results = await Promise.all(Array.from({ length: 24 }, () =>
    enforceAuthRateLimit(request(), db, env, '/auth/forgot-password', now)));
  assert.equal(dbCalls, 0);
  assert.equal(results.filter((r) => r === null).length, 5);
  const blocked = results.filter(Boolean);
  assert.equal(blocked.length, 19);
  for (const response of blocked) {
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get('Retry-After')) > 0);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
});

test('limits survive a new env wrapper, separate IPs/groups, and reset at window expiry', async () => {
  const env = makeEnv();
  const db = await getDb(env);
  const now = 1_800_000_000_000;
  for (let i = 0; i < 5; i++) await enforceAuthRateLimit(request(), db, env, '/auth/forgot-password', now);
  assert.equal((await enforceAuthRateLimit(request(), db, { ...env }, '/auth/forgot-password', now)).status, 429);
  assert.equal(await enforceAuthRateLimit(request('192.0.2.2'), db, env, '/auth/forgot-password', now), null);
  assert.equal(await enforceAuthRateLimit(request(), db, env, '/auth/reset-password', now), null);
  assert.equal(await enforceAuthRateLimit(request(), db, env, '/auth/forgot-password', now + 900_000), null);
});

test('missing edge IP cannot bypass throttling using arbitrary forwarding headers', async () => {
  const env = makeEnv();
  const db = await getDb(env);
  for (let i = 0; i < 6; i++) {
    const req = new Request('https://api.bansify.com/api/auth/forgot-password', {
      method: 'POST', headers: { 'X-Forwarded-For': `192.0.2.${i}` },
    });
    const response = await enforceAuthRateLimit(req, db, env, '/auth/forgot-password');
    assert.equal(response?.status ?? 200, i < 5 ? 200 : 429);
  }
});

test('missing signing secret fails closed with retryable 503 through the router', async () => {
  const env = makeEnv({ JWT_SECRET: '', DEV_MODE: 'false' });
  const response = await worker.fetch(new Request('https://api.bansify.com/api/auth/signin', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: env.AUTH_HUB_URL }, body: '{}',
  }), env);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.getSetCookie().length, 0);
});

test('router enforces discovery throttling while health and identity bootstrap stay exempt', async () => {
  const env = makeEnv();
  for (let i = 0; i < 121; i++) {
    const res = await worker.fetch(new Request('https://api.bansify.com/api/auth/check-username?username=sample', {
      headers: { 'CF-Connecting-IP': '192.0.2.8' },
    }), env);
    assert.equal(res.status, i < 120 ? 200 : 429);
  }
  assert.equal((await worker.fetch(new Request('https://api.bansify.com/api/health'), env)).status, 200);
  assert.equal(authRateLimitPolicy('GET', '/auth/me'), null);
  for (const route of ['/auth/signin', '/auth/signup', '/auth/reset-password', '/oauth/token', '/auth/change-password']) {
    assert.ok(authRateLimitPolicy('POST', route));
    assert.equal(authRateLimitPolicy('GET', route), null);
  }
});
