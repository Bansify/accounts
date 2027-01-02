/**
 * Security, validation, rate limiting, and verifier helpers for the
 * account-level 6-digit Encryption Sync PIN vault (`/api/sync/key/*`).
 */
import type { D1Database, Env } from './types.ts';
import { getSigningSecret, sha256Hex, timingSafeBytesEqual } from './crypto.ts';
import { json } from './http.ts';

export const SYNC_KDF_ALGO = 'pbkdf2-sha256';
export const MIN_KDF_ITERATIONS = 100_000;
export const MAX_KDF_ITERATIONS = 1_000_000;
export const MAX_SYNC_BODY_BYTES = 4096;
export const MAX_ATTEMPTS_DEFAULT = 10;
export const COOLDOWN_5_MS = 15 * 60 * 1000;
export const COOLDOWN_8_MS = 60 * 60 * 1000;
export const WIPE_CONFIRM_HEADER = 'X-Confirm-Vault-Wipe';
export const WIPE_CONFIRM_VALUE = 'WIPE_MY_SYNC_VAULT';

const initializedSyncDbs = new WeakMap<object, Promise<void>>();
const SYNC_KEY_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS sync_key_vault (
    user_id            TEXT PRIMARY KEY,
    wrapped_key        TEXT NOT NULL,
    salt               TEXT NOT NULL,
    iv                 TEXT NOT NULL,
    verifier_hash      TEXT NOT NULL,
    version            INTEGER NOT NULL DEFAULT 1,
    kdf_algo           TEXT NOT NULL DEFAULT 'pbkdf2-sha256',
    kdf_iterations     INTEGER NOT NULL DEFAULT 210000,
    verifier_version   INTEGER NOT NULL DEFAULT 1,
    failed_attempts    INTEGER NOT NULL DEFAULT 0,
    max_attempts       INTEGER NOT NULL DEFAULT 10,
    locked_until       INTEGER NOT NULL DEFAULT 0,
    permanently_locked INTEGER NOT NULL DEFAULT 0,
    updated_at         INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sync_key_audit_log (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL,
    action     TEXT NOT NULL CHECK (action IN ('create', 'unlock_ok', 'unlock_fail', 'change_ok', 'change_fail', 'reset', 'wipe_vault')),
    ip_hash    TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sync_key_audit_user ON sync_key_audit_log (user_id, created_at DESC)`,
  `INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('20_sync_key_vault')`,
];

export async function ensureSyncKeySchema(db: D1Database): Promise<void> {
  const key = db as unknown as object;
  let pending = initializedSyncDbs.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        await db.prepare('SELECT user_id FROM sync_key_vault LIMIT 0').all();
        await db.prepare('SELECT id FROM sync_key_audit_log LIMIT 0').all();
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!/no such table/i.test(msg)) throw err;
      }
      await db.batch(SYNC_KEY_SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
    })().catch((err) => {
      initializedSyncDbs.delete(key);
      throw err;
    });
    initializedSyncDbs.set(key, pending);
  }
  await pending;
}

const TOKEN_CHARSET_RE = /^[A-Za-z0-9+/_=-]+$/;
const encoder = new TextEncoder();

export type SyncKeyAction = 'params' | 'create' | 'unlock' | 'change' | 'delete';
export type SyncAuditAction =
  | 'create'
  | 'unlock_ok'
  | 'unlock_fail'
  | 'change_ok'
  | 'change_fail'
  | 'reset'
  | 'wipe_vault';

export interface SyncVaultRow {
  user_id: string;
  wrapped_key: string;
  salt: string;
  iv: string;
  verifier_hash: string;
  version: number;
  kdf_algo: string;
  kdf_iterations: number;
  verifier_version: number;
  failed_attempts: number;
  max_attempts: number;
  locked_until: number;
  permanently_locked: number;
  updated_at: number;
}

export function getSyncPinPepper(env: Env): string {
  return (env.SYNC_PIN_PEPPER || '').trim();
}

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP')?.trim() || 'unknown-source';
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

export async function computeNewVerifier(
  env: Env,
  userId: string,
  pinAuthHash: string,
): Promise<{ hash: string; version: 1 | 2; pepperProtected: boolean }> {
  const normalized = pinAuthHash.trim();
  const pepper = getSyncPinPepper(env);
  if (pepper) {
    return {
      hash: await hmacSha256Hex(pepper, `sync_pin_v2:${userId}:${normalized}`),
      version: 2,
      pepperProtected: true,
    };
  }
  return {
    hash: await sha256Hex(`sync_pin_v1:${userId}:${normalized}`),
    version: 1,
    pepperProtected: false,
  };
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a.toLowerCase());
  const bBytes = encoder.encode(b.toLowerCase());
  return timingSafeBytesEqual(aBytes, bBytes);
}

export async function verifyStoredProof(
  env: Env,
  userId: string,
  pinAuthHash: string,
  storedHash: string,
  storedVersion: number,
): Promise<
  | { ok: false; misconfigured: true }
  | { ok: boolean; misconfigured: false; upgradeToV2: boolean; upgradedHash?: string }
> {
  const normalized = pinAuthHash.trim();
  const pepper = getSyncPinPepper(env);
  if (storedVersion === 2) {
    if (!pepper) return { ok: false, misconfigured: true };
    const candidate = await hmacSha256Hex(pepper, `sync_pin_v2:${userId}:${normalized}`);
    return {
      ok: constantTimeHexEqual(candidate, storedHash),
      misconfigured: false,
      upgradeToV2: false,
    };
  }

  const candidateV1 = await sha256Hex(`sync_pin_v1:${userId}:${normalized}`);
  const ok = constantTimeHexEqual(candidateV1, storedHash);
  if (ok && pepper) {
    const upgradedHash = await hmacSha256Hex(pepper, `sync_pin_v2:${userId}:${normalized}`);
    return { ok: true, misconfigured: false, upgradeToV2: true, upgradedHash };
  }
  return { ok, misconfigured: false, upgradeToV2: false };
}

export function buildLockState(row: SyncVaultRow | null, nowMs: number) {
  const failedAttempts = row ? Number(row.failed_attempts || 0) : 0;
  const maxAttempts = row ? Math.max(1, Number(row.max_attempts || MAX_ATTEMPTS_DEFAULT)) : MAX_ATTEMPTS_DEFAULT;
  const permanentlyLocked = row ? Number(row.permanently_locked || 0) === 1 : false;
  const lockedUntilMs = row ? Number(row.locked_until || 0) : 0;
  const inCooldown = !permanentlyLocked && lockedUntilMs > nowMs;
  const retryAfterSec = inCooldown ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)) : 0;
  return {
    failedAttempts,
    maxAttempts,
    attemptsRemaining: Math.max(0, maxAttempts - failedAttempts),
    lockedUntil: inCooldown ? new Date(lockedUntilMs).toISOString() : null,
    retryAfterSec,
    permanentlyLocked,
  };
}

function decodeBase64FlexibleLength(raw: string): number {
  const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  try {
    return atob(padded).length;
  } catch {
    return -1;
  }
}

export function isValidEncodedToken(val: unknown, minLen: number, maxLen: number): val is string {
  return (
    typeof val === 'string' &&
    val.length >= minLen &&
    val.length <= maxLen &&
    TOKEN_CHARSET_RE.test(val)
  );
}

export function validateKdfParams(kdfAlgo: unknown, kdfIterations: unknown): string | null {
  if (kdfAlgo !== SYNC_KDF_ALGO) return 'kdfAlgo must be pbkdf2-sha256.';
  if (
    typeof kdfIterations !== 'number' ||
    !Number.isInteger(kdfIterations) ||
    kdfIterations < MIN_KDF_ITERATIONS ||
    kdfIterations > MAX_KDF_ITERATIONS
  ) {
    return `kdfIterations must be an integer between ${MIN_KDF_ITERATIONS} and ${MAX_KDF_ITERATIONS}.`;
  }
  return null;
}

export function validateEnvelopeFields(body: Record<string, unknown>, authField: string): string | null {
  const kdfErr = validateKdfParams(body.kdfAlgo, body.kdfIterations);
  if (kdfErr) return kdfErr;
  if (!isValidEncodedToken(body.salt, 20, 64) || decodeBase64FlexibleLength(body.salt) !== 16) {
    return 'salt must encode exactly 16 random bytes.';
  }
  if (!isValidEncodedToken(body.iv, 16, 32) || decodeBase64FlexibleLength(body.iv) !== 12) {
    return 'iv must encode exactly 12 random bytes.';
  }
  if (!isValidEncodedToken(body.wrappedKey, 24, 512)) {
    return 'wrappedKey format is invalid.';
  }
  const wrappedLen = decodeBase64FlexibleLength(body.wrappedKey);
  if (wrappedLen < 17 || wrappedLen > 320) {
    return 'wrappedKey byte length is invalid.';
  }
  const authVal = typeof body[authField] === 'string' ? (body[authField] as string).trim() : '';
  if (!isValidEncodedToken(authVal, 32, 128)) {
    return `${authField} format is invalid.`;
  }
  return null;
}

export async function readLimitedJson(
  request: Request,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  const contentLen = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(contentLen) && contentLen > MAX_SYNC_BODY_BYTES) {
    return { ok: false, response: json({ error: 'payload_too_large', message: 'Request body exceeds 4 KB.' }, 413) };
  }
  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_SYNC_BODY_BYTES) {
    return { ok: false, response: json({ error: 'payload_too_large', message: 'Request body exceeds 4 KB.' }, 413) };
  }
  if (raw.byteLength === 0) return { ok: true, data: {} };
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(raw));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, response: json({ error: 'invalid_json', message: 'Expected a JSON object.' }, 400) };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: json({ error: 'invalid_json', message: 'Malformed JSON body.' }, 400) };
  }
}

export async function logSyncKeyAudit(
  db: D1Database,
  userId: string,
  action: SyncAuditAction,
  request: Request,
  nowMs = Date.now(),
): Promise<void> {
  const ipHash = (await sha256Hex(`sync_key_ip:${clientIp(request)}`)).slice(0, 24);
  await db
    .prepare(
      `INSERT INTO sync_key_audit_log (id, user_id, action, ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), userId, action, ipHash, nowMs)
    .run()
    .catch(() => undefined);
}

/* --------------------- Per-user + per-IP fixed-window rate limiter --------------------- */
type CounterEntry = { hits: number; expiresAt: number };
const MAX_LOCAL_BUCKETS = 4096;
const countersByDb = new WeakMap<object, Map<string, CounterEntry>>();

export function resetSyncKeyRateLimits(db?: D1Database, env?: Env): void {
  if (db && typeof db === 'object') countersByDb.delete(db as unknown as object);
  else if (env && typeof env === 'object') countersByDb.delete(env as unknown as object);
}

function localStore(db: D1Database, env: Env): Map<string, CounterEntry> {
  const key = (db && typeof db === 'object' ? db : env) as object;
  let map = countersByDb.get(key);
  if (!map) {
    map = new Map<string, CounterEntry>();
    countersByDb.set(key, map);
  }
  return map;
}

function getEdgeCache(): Cache | undefined {
  return typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache })?.default : undefined;
}

async function consumeBucket(
  store: Map<string, CounterEntry>,
  bucket: string,
  limit: number,
  windowSec: number,
  nowSec: number,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const windowStart = Math.floor(nowSec / windowSec) * windowSec;
  const expiresAt = windowStart + windowSec;
  const fullKey = `${bucket}:${windowStart}`;
  const cache = getEdgeCache();
  const cached = store.get(fullKey);
  let edgeHits = 0;
  if ((!cached || cached.expiresAt <= nowSec) && cache) {
    const hit = await cache.match(new Request(`https://accounts-edge-cache.internal/v1/sync-rate/${fullKey}`)).catch(() => undefined);
    const data = hit ? ((await hit.json().catch(() => null)) as CounterEntry | null) : null;
    if (data && typeof data.hits === 'number' && data.expiresAt > nowSec) edgeHits = data.hits;
  }

  const current = store.get(fullKey);
  const baseHits = current && current.expiresAt > nowSec ? current.hits : edgeHits;
  const hits = Math.min(baseHits + 1, limit + 1);
  if (store.size >= MAX_LOCAL_BUCKETS) {
    for (const [k, v] of store) {
      if (v.expiresAt <= nowSec) store.delete(k);
    }
    const oldest = store.keys().next().value;
    if (oldest && store.size >= MAX_LOCAL_BUCKETS) store.delete(oldest);
  }
  store.set(fullKey, { hits, expiresAt });

  if (cache && (hits === 1 || hits === limit + 1)) {
    const ttl = Math.max(1, expiresAt - nowSec);
    await cache
      .put(
        new Request(`https://accounts-edge-cache.internal/v1/sync-rate/${fullKey}`),
        new Response(JSON.stringify({ hits, expiresAt }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` },
        }),
      )
      .catch(() => undefined);
  }

  return { allowed: hits <= limit, retryAfter: Math.max(1, expiresAt - nowSec) };
}

export async function enforceSyncKeyRateLimit(
  request: Request,
  db: D1Database,
  env: Env,
  action: SyncKeyAction,
  userId: string,
  nowMs = Date.now(),
): Promise<Response | null> {
  const nowSec = Math.floor(nowMs / 1000);
  const secret = getSigningSecret(env);
  const store = localStore(db, env);
  const isDelete = action === 'delete';
  const limit = isDelete ? 3 : 15;
  const windowSec = isDelete ? 600 : 60;

  const userBucket = await sha256Hex(`${secret}\0sync-key-user\0${action}\0${userId}`);
  const userCheck = await consumeBucket(store, userBucket, limit, windowSec, nowSec);
  if (!userCheck.allowed) {
    return json(
      { error: 'rate_limited', message: 'Too many requests. Please wait before trying again.', retryAfterSec: userCheck.retryAfter },
      429,
      { 'Retry-After': String(userCheck.retryAfter), 'Cache-Control': 'no-store' },
    );
  }

  if (!isDelete) {
    const ipBucket = await sha256Hex(`${secret}\0sync-key-ip\0${action}\0${clientIp(request)}`);
    const ipCheck = await consumeBucket(store, ipBucket, limit, windowSec, nowSec);
    if (!ipCheck.allowed) {
      return json(
        { error: 'rate_limited', message: 'Too many requests from this network. Please wait before trying again.', retryAfterSec: ipCheck.retryAfter },
        429,
        { 'Retry-After': String(ipCheck.retryAfter), 'Cache-Control': 'no-store' },
      );
    }
  }
  return null;
}
