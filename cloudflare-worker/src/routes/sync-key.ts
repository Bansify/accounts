/**
 * Account-level 6-digit Encryption Sync PIN vault routes (`/api/sync/key/*`).
 * Shared across every first-party Bansify app via OAuth Bearer token or session cookie.
 */
import type { D1Database, Env, ResponseWrapper } from '../types.ts';
import { json } from '../http.ts';
import { oauthAccess } from '../oauth-access.ts';
import { resolveSession } from '../sessions.ts';
import {
  buildLockState,
  computeNewVerifier,
  COOLDOWN_5_MS,
  COOLDOWN_8_MS,
  enforceSyncKeyRateLimit,
  ensureSyncKeySchema,
  getSyncPinPepper,
  isValidEncodedToken,
  logSyncKeyAudit,
  MAX_ATTEMPTS_DEFAULT,
  readLimitedJson,
  SYNC_KDF_ALGO,
  validateEnvelopeFields,
  verifyStoredProof,
  WIPE_CONFIRM_HEADER,
  WIPE_CONFIRM_VALUE,
  type SyncVaultRow,
} from '../sync-key-security.ts';

async function resolveSyncKeyUser(
  request: Request,
  db: D1Database,
  env: Env,
): Promise<{ uid: string; cookies: string[] } | Response> {
  const authHeader = request.headers.get('Authorization');
  if (authHeader !== null) {
    const ctx = await oauthAccess(request, db, env);
    if (!ctx) return json({ error: 'invalid_token', message: 'Invalid or expired access token.' }, 401);
    return { uid: ctx.uid, cookies: [] };
  }
  const session = await resolveSession(request, db, env);
  if (!session.ok || !session.authUser) {
    return json({ error: 'unauthorized', message: 'Please sign in first.' }, 401);
  }
  return { uid: session.authUser.id, cookies: session.newCookies || [] };
}

async function fetchVaultRow(db: D1Database, userId: string): Promise<SyncVaultRow | null> {
  return (await db
    .prepare('SELECT * FROM sync_key_vault WHERE user_id = ? LIMIT 1')
    .bind(userId)
    .first()) as SyncVaultRow | null;
}

function lockErrorResponse(row: SyncVaultRow, nowMs: number): Response {
  const state = buildLockState(row, nowMs);
  if (state.permanentlyLocked) {
    return json(
      { error: 'pin_permanently_locked', message: 'This Sync vault is permanently locked after too many wrong attempts.', ...state },
      423,
    );
  }
  return json(
    { error: 'pin_cooldown', message: 'Too many wrong PIN attempts. Wait for the cooldown timer before trying again.', ...state },
    429,
    { 'Retry-After': String(Math.max(1, state.retryAfterSec)) },
  );
}

async function reserveAttempt(db: D1Database, userId: string, nowMs: number): Promise<boolean> {
  const res = await db
    .prepare(
      `UPDATE sync_key_vault
          SET failed_attempts = failed_attempts + 1,
              locked_until = CASE
                WHEN (failed_attempts + 1) >= max_attempts THEN 0
                WHEN (failed_attempts + 1) = 8 THEN ?
                WHEN (failed_attempts + 1) = 5 THEN ?
                ELSE 0
              END,
              permanently_locked = CASE
                WHEN (failed_attempts + 1) >= max_attempts THEN 1
                ELSE 0
              END,
              updated_at = ?
        WHERE user_id = ?
          AND permanently_locked = 0
          AND locked_until <= ?
          AND failed_attempts < max_attempts`,
    )
    .bind(nowMs + COOLDOWN_8_MS, nowMs + COOLDOWN_5_MS, nowMs, userId, nowMs)
    .run();
  return (res.meta?.changes || 0) === 1;
}

export async function handleSyncKeyRoute(
  request: Request,
  url: URL,
  db: D1Database,
  env: Env,
  route: string,
  withCors: ResponseWrapper,
): Promise<Response | null> {
  if (route !== '/sync/key' && !route.startsWith('/sync/key/')) return null;

  const auth = await resolveSyncKeyUser(request, db, env);
  if (auth instanceof Response) return withCors(auth);
  const { uid, cookies } = auth;
  const respond = (res: Response) => withCors(res, cookies);
  try {
    await ensureSyncKeySchema(db);
  } catch (err) {
    console.error('Sync PIN schema error:', err);
    return respond(
      json(
        {
          error: 'migration_required',
          message: 'Sync PIN database table is not ready yet. Run migration 0020_sync_key_vault.sql and try again.',
        },
        503,
      ),
    );
  }
  const nowMs = Date.now();

  // --------------------------------------------------- GET /api/sync/key/status
  if (route === '/sync/key/status' && request.method === 'GET') {
    const row = await fetchVaultRow(db, uid);
    if (!row) {
      return respond(
        json({
          ok: true,
          exists: false,
          version: null,
          kdfAlgo: null,
          kdfIterations: null,
          verifierVersion: null,
          pepperProtected: Boolean(getSyncPinPepper(env)),
          failedAttempts: 0,
          maxAttempts: MAX_ATTEMPTS_DEFAULT,
          attemptsRemaining: MAX_ATTEMPTS_DEFAULT,
          lockedUntil: null,
          retryAfterSec: 0,
          permanentlyLocked: false,
          updatedAt: null,
        }),
      );
    }
    return respond(
      json({
        ok: true,
        exists: true,
        version: Number(row.version),
        kdfAlgo: String(row.kdf_algo),
        kdfIterations: Number(row.kdf_iterations),
        verifierVersion: Number(row.verifier_version),
        pepperProtected: Number(row.verifier_version) === 2,
        ...buildLockState(row, nowMs),
        updatedAt: new Date(Number(row.updated_at)).toISOString(),
      }),
    );
  }

  // --------------------------------------------------- GET /api/sync/key/params
  if (route === '/sync/key/params' && request.method === 'GET') {
    const limited = await enforceSyncKeyRateLimit(request, db, env, 'params', uid, nowMs);
    if (limited) return respond(limited);
    const row = await fetchVaultRow(db, uid);
    if (!row) return respond(json({ error: 'key_not_found', message: 'No Encryption Sync PIN is set.' }, 404));
    const lock = buildLockState(row, nowMs);
    if (lock.permanentlyLocked || lock.retryAfterSec > 0) return respond(lockErrorResponse(row, nowMs));
    return respond(
      json({
        ok: true,
        salt: String(row.salt),
        version: Number(row.version),
        kdfAlgo: String(row.kdf_algo),
        kdfIterations: Number(row.kdf_iterations),
        pepperProtected: Number(row.verifier_version) === 2,
        ...lock,
      }),
    );
  }

  // ------------------------------------------------------- PUT /api/sync/key
  if (route === '/sync/key' && request.method === 'PUT') {
    const limited = await enforceSyncKeyRateLimit(request, db, env, 'create', uid, nowMs);
    if (limited) return respond(limited);
    const parsed = await readLimitedJson(request);
    if (!parsed.ok) return respond(parsed.response);
    const body = parsed.data;
    const validationError = validateEnvelopeFields(body, 'pinAuthHash');
    if (validationError) return respond(json({ error: 'invalid_request', message: validationError }, 400));

    const verifier = await computeNewVerifier(env, uid, String(body.pinAuthHash));
    const insertRes = await db
      .prepare(
        `INSERT OR IGNORE INTO sync_key_vault (
           user_id, wrapped_key, salt, iv, verifier_hash, version, kdf_algo,
           kdf_iterations, verifier_version, failed_attempts, max_attempts,
           locked_until, permanently_locked, updated_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, 0, ?, 0, 0, ?)`,
      )
      .bind(
        uid,
        String(body.wrappedKey),
        String(body.salt),
        String(body.iv),
        verifier.hash,
        SYNC_KDF_ALGO,
        Number(body.kdfIterations),
        verifier.version,
        MAX_ATTEMPTS_DEFAULT,
        nowMs,
      )
      .run();

    if ((insertRes.meta?.changes || 0) !== 1) {
      return respond(json({ error: 'key_already_exists', message: 'An Encryption Sync PIN is already set for this account.' }, 409));
    }

    await logSyncKeyAudit(db, uid, 'create', request, nowMs);
    return respond(
      json({
        ok: true,
        version: 1,
        kdfAlgo: SYNC_KDF_ALGO,
        kdfIterations: Number(body.kdfIterations),
        verifierVersion: verifier.version,
        pepperProtected: verifier.pepperProtected,
        updatedAt: new Date(nowMs).toISOString(),
      }),
    );
  }

  // ------------------------------------------------ POST /api/sync/key/unlock
  if (route === '/sync/key/unlock' && request.method === 'POST') {
    const limited = await enforceSyncKeyRateLimit(request, db, env, 'unlock', uid, nowMs);
    if (limited) return respond(limited);
    const parsed = await readLimitedJson(request);
    if (!parsed.ok) return respond(parsed.response);
    const pinAuthHash = typeof parsed.data.pinAuthHash === 'string' ? parsed.data.pinAuthHash.trim() : '';
    if (!isValidEncodedToken(pinAuthHash, 32, 128)) {
      return respond(json({ error: 'invalid_request', message: 'pinAuthHash format is invalid.' }, 400));
    }

    const row = await fetchVaultRow(db, uid);
    if (!row) return respond(json({ error: 'key_not_found', message: 'No Encryption Sync PIN is set.' }, 404));
    const initialLock = buildLockState(row, nowMs);
    if (initialLock.permanentlyLocked || initialLock.retryAfterSec > 0) return respond(lockErrorResponse(row, nowMs));
    if (Number(row.verifier_version) === 2 && !getSyncPinPepper(env)) {
      return respond(json({ error: 'server_misconfigured', message: 'Sync PIN verification is temporarily unavailable.' }, 503));
    }

    const reserved = await reserveAttempt(db, uid, nowMs);
    if (!reserved) {
      const fresh = await fetchVaultRow(db, uid);
      return respond(fresh ? lockErrorResponse(fresh, nowMs) : json({ error: 'key_not_found' }, 404));
    }

    const check = await verifyStoredProof(env, uid, pinAuthHash, String(row.verifier_hash), Number(row.verifier_version));
    if (check.misconfigured) {
      return respond(json({ error: 'server_misconfigured', message: 'Sync PIN verification is temporarily unavailable.' }, 503));
    }
    if (!check.ok) {
      await logSyncKeyAudit(db, uid, 'unlock_fail', request, nowMs);
      const updated = await fetchVaultRow(db, uid);
      if (!updated) return respond(json({ error: 'key_not_found' }, 404));
      const lock = buildLockState(updated, nowMs);
      if (lock.permanentlyLocked || lock.retryAfterSec > 0) return respond(lockErrorResponse(updated, nowMs));
      return respond(json({ error: 'wrong_pin', message: `Incorrect Sync PIN. ${lock.attemptsRemaining} attempt${lock.attemptsRemaining === 1 ? '' : 's'} remaining.`, ...lock }, 403));
    }

    if (check.upgradeToV2 && check.upgradedHash) {
      await db
        .prepare(
          `UPDATE sync_key_vault
              SET failed_attempts = 0, locked_until = 0, permanently_locked = 0,
                  verifier_hash = ?, verifier_version = 2, updated_at = ?
            WHERE user_id = ?`,
        )
        .bind(check.upgradedHash, nowMs, uid)
        .run();
    } else {
      await db
        .prepare(
          `UPDATE sync_key_vault
              SET failed_attempts = 0, locked_until = 0, permanently_locked = 0, updated_at = ?
            WHERE user_id = ?`,
        )
        .bind(nowMs, uid)
        .run();
    }

    await logSyncKeyAudit(db, uid, 'unlock_ok', request, nowMs);
    return respond(
      json({
        ok: true,
        wrappedKey: String(row.wrapped_key),
        salt: String(row.salt),
        iv: String(row.iv),
        version: Number(row.version),
        kdfAlgo: String(row.kdf_algo),
        kdfIterations: Number(row.kdf_iterations),
        pepperProtected: check.upgradeToV2 ? true : Number(row.verifier_version) === 2,
      }),
    );
  }

  // ------------------------------------------------ POST /api/sync/key/change
  if (route === '/sync/key/change' && request.method === 'POST') {
    const limited = await enforceSyncKeyRateLimit(request, db, env, 'change', uid, nowMs);
    if (limited) return respond(limited);
    const parsed = await readLimitedJson(request);
    if (!parsed.ok) return respond(parsed.response);
    const body = parsed.data;
    const currentPinAuthHash = typeof body.currentPinAuthHash === 'string' ? body.currentPinAuthHash.trim() : '';
    if (!isValidEncodedToken(currentPinAuthHash, 32, 128)) {
      return respond(json({ error: 'invalid_request', message: 'currentPinAuthHash format is invalid.' }, 400));
    }
    const envError = validateEnvelopeFields(body, 'newPinAuthHash');
    if (envError) return respond(json({ error: 'invalid_request', message: envError }, 400));

    const row = await fetchVaultRow(db, uid);
    if (!row) return respond(json({ error: 'key_not_found', message: 'No Encryption Sync PIN is set.' }, 404));
    const initialLock = buildLockState(row, nowMs);
    if (initialLock.permanentlyLocked || initialLock.retryAfterSec > 0) return respond(lockErrorResponse(row, nowMs));
    if (Number(row.verifier_version) === 2 && !getSyncPinPepper(env)) {
      return respond(json({ error: 'server_misconfigured', message: 'Sync PIN verification is temporarily unavailable.' }, 503));
    }

    const reserved = await reserveAttempt(db, uid, nowMs);
    if (!reserved) {
      const fresh = await fetchVaultRow(db, uid);
      return respond(fresh ? lockErrorResponse(fresh, nowMs) : json({ error: 'key_not_found' }, 404));
    }

    const check = await verifyStoredProof(env, uid, currentPinAuthHash, String(row.verifier_hash), Number(row.verifier_version));
    if (check.misconfigured) {
      return respond(json({ error: 'server_misconfigured', message: 'Sync PIN verification is temporarily unavailable.' }, 503));
    }
    if (!check.ok) {
      await logSyncKeyAudit(db, uid, 'change_fail', request, nowMs);
      const updated = await fetchVaultRow(db, uid);
      if (!updated) return respond(json({ error: 'key_not_found' }, 404));
      const lock = buildLockState(updated, nowMs);
      if (lock.permanentlyLocked || lock.retryAfterSec > 0) return respond(lockErrorResponse(updated, nowMs));
      return respond(json({ error: 'wrong_pin', message: `Incorrect Sync PIN. ${lock.attemptsRemaining} attempt${lock.attemptsRemaining === 1 ? '' : 's'} remaining.`, ...lock }, 403));
    }

    const nextVerifier = await computeNewVerifier(env, uid, String(body.newPinAuthHash));
    const nextVersion = Number(row.version) + 1;
    await db
      .prepare(
        `UPDATE sync_key_vault
            SET wrapped_key = ?, salt = ?, iv = ?, verifier_hash = ?,
                version = ?, kdf_algo = ?, kdf_iterations = ?, verifier_version = ?,
                failed_attempts = 0, locked_until = 0, permanently_locked = 0, updated_at = ?
          WHERE user_id = ?`,
      )
      .bind(
        String(body.wrappedKey),
        String(body.salt),
        String(body.iv),
        nextVerifier.hash,
        nextVersion,
        SYNC_KDF_ALGO,
        Number(body.kdfIterations),
        nextVerifier.version,
        nowMs,
        uid,
      )
      .run();

    await logSyncKeyAudit(db, uid, 'change_ok', request, nowMs);
    return respond(
      json({
        ok: true,
        version: nextVersion,
        kdfAlgo: SYNC_KDF_ALGO,
        kdfIterations: Number(body.kdfIterations),
        verifierVersion: nextVerifier.version,
        pepperProtected: nextVerifier.pepperProtected,
        updatedAt: new Date(nowMs).toISOString(),
      }),
    );
  }

  // ---------------------------------------------------- DELETE /api/sync/key
  if (route === '/sync/key' && request.method === 'DELETE') {
    const limited = await enforceSyncKeyRateLimit(request, db, env, 'delete', uid, nowMs);
    if (limited) return respond(limited);
    const wipeVault = url.searchParams.get('wipeVault') === '1';
    if (wipeVault && request.headers.get(WIPE_CONFIRM_HEADER) !== WIPE_CONFIRM_VALUE) {
      return respond(
        json(
          { error: 'confirmation_required', message: `Header ${WIPE_CONFIRM_HEADER}: ${WIPE_CONFIRM_VALUE} is required.` },
          400,
        ),
      );
    }

    await db.prepare('DELETE FROM sync_key_vault WHERE user_id = ?').bind(uid).run();
    await logSyncKeyAudit(db, uid, wipeVault ? 'wipe_vault' : 'reset', request, nowMs);
    return respond(json({ ok: true, wipedVault: wipeVault }));
  }

  return null;
}
