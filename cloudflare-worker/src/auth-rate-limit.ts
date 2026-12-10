/** Edge-cache and isolate-backed fixed-window abuse control (zero D1 writes). */
import type { D1Database, Env } from './types.ts';
import { getSigningSecret, sha256Hex } from './crypto.ts';
import { json } from './http.ts';

type Policy = { group: string; limit: number; seconds: number };
type CounterEntry = { hits: number; expiresAt: number };

const MAX_LOCAL_BUCKETS = 4096;
const scopedCounters = new WeakMap<object, Map<string, CounterEntry>>();

function getLocalCounters(db: D1Database | undefined, env: Env): Map<string, CounterEntry> {
  const key = (db && typeof db === 'object' ? db : env) as object;
  let map = scopedCounters.get(key);
  if (!map) {
    map = new Map<string, CounterEntry>();
    scopedCounters.set(key, map);
  }
  return map;
}

export function resetAuthRateLimits(db?: D1Database, env?: Env): void {
  if (db && typeof db === 'object') {
    scopedCounters.delete(db as unknown as object);
  } else if (env && typeof env === 'object') {
    scopedCounters.delete(env as unknown as object);
  }
}

function getEdgeCache(): Cache | undefined {
  return typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache })?.default : undefined;
}

function pruneExpiredLocal(store: Map<string, CounterEntry>, now: number): void {
  for (const [key, entry] of store) {
    if (entry.expiresAt <= now) store.delete(key);
  }
  while (store.size >= MAX_LOCAL_BUCKETS) {
    const oldest = store.keys().next().value;
    if (!oldest) break;
    store.delete(oldest);
  }
}

async function readEdgeCounter(bucket: string, now: number): Promise<number> {
  const cache = getEdgeCache();
  if (!cache) return 0;
  const req = new Request(`https://accounts-edge-cache.internal/v1/rate/${bucket}`, { method: 'GET' });
  const hit = await cache.match(req).catch(() => undefined);
  if (!hit) return 0;
  const data = await hit.json().catch(() => null) as CounterEntry | null;
  if (!data || typeof data.hits !== 'number' || typeof data.expiresAt !== 'number' || data.expiresAt <= now) {
    return 0;
  }
  return data.hits;
}

async function writeEdgeCounter(bucket: string, hits: number, expiresAt: number, now: number): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  const ttl = Math.max(1, expiresAt - now);
  const req = new Request(`https://accounts-edge-cache.internal/v1/rate/${bucket}`, { method: 'GET' });
  await cache.put(
    req,
    new Response(JSON.stringify({ hits, expiresAt }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` },
    }),
  ).catch(() => undefined);
}

export function authRateLimitPolicy(method: string, route: string): Policy | null {
  if (['GET', 'POST'].includes(method) && ['/auth/check-username', '/auth/check-identifier'].includes(route)) {
    return { group: 'discovery', limit: 120, seconds: 60 };
  }
  if (method === 'GET' && route === '/auth/google/callback') return { group: 'google-callback', limit: 60, seconds: 600 };
  if (['GET', 'POST'].includes(method) && ['/oauth/authorize', '/oauth/decision', '/oauth/authorize/decision'].includes(route)) return { group: 'oauth-authorize', limit: 30, seconds: 60 };
  if (method === 'POST' && route === '/oauth/revoke') return { group: 'oauth-revoke', limit: 30, seconds: 60 };
  if (method !== 'POST') return null;
  if (route === '/auth/google/unlink') return { group: 'google-unlink', limit: 10, seconds: 600 };
  if (route === '/auth/google/start') return { group: 'google-start', limit: 30, seconds: 600 };
  if (route === '/auth/google/finish') return { group: 'google-finish', limit: 10, seconds: 600 };
  switch (route) {
    case '/auth/signin': return { group: 'signin', limit: 60, seconds: 600 };
    case '/auth/signup': return { group: 'signup', limit: 10, seconds: 3600 };
    case '/auth/recovery-email/request': return { group: 'recovery-change', limit: 5, seconds: 900 };
    case '/auth/recovery-email/verify': return { group: 'recovery-verify', limit: 30, seconds: 900 };
    case '/auth/forgot-password': return { group: 'recovery', limit: 5, seconds: 900 };
    case '/auth/reset-password': return { group: 'reset', limit: 30, seconds: 900 };
    case '/auth/update-profile': return { group: 'profile-update', limit: 60, seconds: 600 };
    case '/auth/delete-account': return { group: 'account-delete', limit: 10, seconds: 600 };
    case '/auth/add-password':
    case '/auth/change-password': return { group: 'password-change', limit: 10, seconds: 600 };
    case '/oauth/token': return { group: 'oauth-token', limit: 120, seconds: 60 };
    default: return null;
  }
}

export async function enforceAuthRateLimit(
  request: Request,
  _db: D1Database,
  env: Env,
  route: string,
  nowMs = Date.now(),
): Promise<Response | null> {
  const policy = authRateLimitPolicy(request.method, route);
  if (!policy) return null;
  const now = Math.floor(nowMs / 1000);
  const windowStart = Math.floor(now / policy.seconds) * policy.seconds;
  const expiresAt = windowStart + policy.seconds;
  // Only the Cloudflare-provided edge IP is used. Never trust X-Forwarded-For.
  // Headerless internal callers share one bucket instead of bypassing enforcement.
  const source = request.headers.get('CF-Connecting-IP')?.trim() || 'unknown-source';
  const bucket = await sha256Hex(`${getSigningSecret(env)}\0auth-limit\0${policy.group}\0${source}\0${windowStart}`);

  const store = getLocalCounters(_db, env);
  const cached = store.get(bucket);
  const edgeHits = (!cached || cached.expiresAt <= now) ? await readEdgeCounter(bucket, now) : 0;

  // Re-read after any async cache lookup so concurrent requests in this isolate increment atomically.
  const current = store.get(bucket);
  const baseHits = current && current.expiresAt > now ? current.hits : edgeHits;
  const hits = Math.min(baseHits + 1, policy.limit + 1);
  if (store.size >= MAX_LOCAL_BUCKETS) pruneExpiredLocal(store, now);
  store.set(bucket, { hits, expiresAt });

  if (hits === 1 || hits === policy.limit + 1) {
    await writeEdgeCounter(bucket, hits, expiresAt, now);
  }
  if (hits <= policy.limit) return null;
  return json(
    { error: 'rate_limited', message: 'Too many attempts. Please wait before trying again.' },
    429,
    { 'Retry-After': String(Math.max(1, expiresAt - now)), 'Cache-Control': 'no-store' },
  );
}
