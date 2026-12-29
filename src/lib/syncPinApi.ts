/**
 * Client for the account-level 6-digit Encryption Sync PIN vault (`/api/sync/key/*`).
 * Uses first-party HttpOnly session cookies by default (or an explicit OAuth Bearer token),
 * and only requests a short-lived memory-only Browser OAuth token during best-effort vault wipe.
 */
import { api, buildAuthHeaders } from './api.ts';
import { apiUrl, browserApiUrl } from './config.ts';
import {
  clampKdfIterations,
  createSyncKeyEnvelope,
  deriveSyncPinKeys,
  rewrapSyncKeyEnvelope,
  type SyncKeyChangePayload,
  type SyncKeyEnvelope,
} from './syncPinCrypto.ts';

export interface SyncKeyStatus {
  ok: boolean;
  exists: boolean;
  version: number | null;
  kdfAlgo: string | null;
  kdfIterations: number | null;
  verifierVersion: number | null;
  pepperProtected: boolean;
  failedAttempts: number;
  maxAttempts: number;
  attemptsRemaining: number;
  lockedUntil: string | null;
  retryAfterSec: number;
  permanentlyLocked: boolean;
  updatedAt: string | null;
}

export interface SyncKeyParamsResponse {
  ok: boolean;
  salt: string;
  version: number;
  kdfAlgo: string;
  kdfIterations: number;
  pepperProtected: boolean;
  failedAttempts?: number;
  maxAttempts?: number;
  attemptsRemaining?: number;
  lockedUntil?: string | null;
  retryAfterSec?: number;
  permanentlyLocked?: boolean;
}

export interface SyncKeyUnlockResponse {
  ok: boolean;
  wrappedKey: string;
  salt: string;
  iv: string;
  version: number;
  kdfAlgo: string;
  kdfIterations: number;
  pepperProtected: boolean;
}

export interface SyncPinApiError {
  status: number;
  code: string;
  message: string;
  attemptsRemaining?: number;
  lockedUntil?: string | null;
  retryAfterSec?: number;
  permanentlyLocked?: boolean;
}

export interface SyncPinResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: SyncPinApiError | null;
}

interface CachedSyncToken {
  accountId: string;
  token: string;
  expiresAtMs: number;
}

let cachedToken: CachedSyncToken | null = null;
const statusListeners = new Set<() => void>();

export function clearCachedSyncToken(): void {
  cachedToken = null;
}

export function onSyncPinStatusChanged(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function notifySyncPinStatusChanged(): void {
  for (const listener of statusListeners) listener();
}

export function formatCooldown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

interface SyncTokenMintResponse {
  ok: boolean;
  access_token: string;
  expires_in: number;
  account_id: string;
}

async function getSyncAccessToken(accountId: string): Promise<SyncPinResult<{ token: string; accountId: string }>> {
  const now = Date.now();
  if (cachedToken && cachedToken.accountId === accountId && cachedToken.expiresAtMs > now + 30_000) {
    return { ok: true, status: 200, data: { token: cachedToken.token, accountId: cachedToken.accountId }, error: null };
  }

  const res = await api.post<SyncTokenMintResponse>('/auth/sync-token', {});
  if (!res.ok || !res.data?.access_token) {
    const code = res.data && 'error' in res.data ? String((res.data as { error?: unknown }).error || 'auth_unavailable') : 'auth_unavailable';
    return {
      ok: false,
      status: res.status,
      data: null,
      error: {
        status: res.status,
        code,
        message: res.error || 'Could not authorize Browser Sync right now. Please try again.',
      },
    };
  }

  const resolvedAccountId = String(res.data.account_id || accountId).trim();
  const ttlSec = Math.max(60, Number(res.data.expires_in) || 300);
  cachedToken = {
    accountId: resolvedAccountId,
    token: res.data.access_token,
    expiresAtMs: now + ttlSec * 1000,
  };
  return { ok: true, status: 200, data: { token: res.data.access_token, accountId: resolvedAccountId }, error: null };
}

function parseRetryAfterSeconds(res: Response, body: Record<string, unknown> | null): number {
  const headerVal = Number(res.headers.get('Retry-After'));
  if (Number.isFinite(headerVal) && headerVal > 0) return Math.ceil(headerVal);
  const bodyVal = Number(body?.retryAfterSec);
  if (Number.isFinite(bodyVal) && bodyVal > 0) return Math.ceil(bodyVal);
  if (typeof body?.lockedUntil === 'string') {
    const diffMs = Date.parse(body.lockedUntil) - Date.now();
    if (Number.isFinite(diffMs) && diffMs > 0) return Math.ceil(diffMs / 1000);
  }
  return 0;
}

function buildSyncError(res: Response, body: Record<string, unknown> | null): SyncPinApiError {
  const code = String(body?.error || body?.code || `http_${res.status}`);
  const retryAfterSec = parseRetryAfterSeconds(res, body);
  const attemptsRemaining = typeof body?.attemptsRemaining === 'number' ? body.attemptsRemaining : undefined;
  const lockedUntil = typeof body?.lockedUntil === 'string' ? body.lockedUntil : null;
  const permanentlyLocked = res.status === 423 || body?.permanentlyLocked === true || code === 'pin_permanently_locked';

  let message = String(body?.message || '');
  if (!message) {
    if (code === 'wrong_pin') {
      message =
        typeof attemptsRemaining === 'number'
          ? `Incorrect Sync PIN. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`
          : 'Incorrect Sync PIN.';
    } else if (res.status === 429 || code === 'pin_cooldown') {
      message = 'Too many wrong PIN attempts. Wait for the cooldown timer before trying again.';
    } else if (permanentlyLocked) {
      message = 'This Sync vault is permanently locked after too many wrong attempts. Reset the vault to start over.';
    } else if (res.status === 409) {
      message = 'An Encryption Sync PIN is already set for this account.';
    } else if (res.status === 503 || code === 'server_misconfigured') {
      message = 'Browser Sync security service is temporarily unavailable. Please try again later.';
    } else {
      message = `Sync PIN request failed (${res.status}).`;
    }
  }

  return {
    status: res.status,
    code,
    message,
    attemptsRemaining,
    lockedUntil,
    retryAfterSec,
    permanentlyLocked,
  };
}

async function syncFetch<T>(
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
  explicitToken?: string | null,
): Promise<SyncPinResult<T>> {
  const headers = buildAuthHeaders({
    ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers || {}),
  });
  if (explicitToken) {
    headers.Authorization = `Bearer ${explicitToken}`;
  }

  try {
    const res = await fetch(apiUrl(path), {
      method: init.method || 'GET',
      credentials: explicitToken ? 'omit' : 'include',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, error: buildSyncError(res, body) };
    }
    return { ok: true, status: res.status, data: body as T, error: null };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: {
        status: 0,
        code: 'network_error',
        message: 'Cannot reach Accounts right now. Check your connection and try again.',
      },
    };
  }
}

export function getSyncKeyStatus(_accountId: string, accessToken?: string | null) {
  return syncFetch<SyncKeyStatus>('/sync/key/status', { method: 'GET' }, accessToken);
}

export function getSyncKeyParams(_accountId: string, accessToken?: string | null) {
  return syncFetch<SyncKeyParamsResponse>('/sync/key/params', { method: 'GET' }, accessToken);
}

export function putSyncKey(_accountId: string, envelope: SyncKeyEnvelope, accessToken?: string | null) {
  return syncFetch<SyncKeyStatus>('/sync/key', { method: 'PUT', body: envelope }, accessToken);
}

export function unlockSyncKey(_accountId: string, pinAuthHash: string, accessToken?: string | null) {
  return syncFetch<SyncKeyUnlockResponse>(
    '/sync/key/unlock',
    { method: 'POST', body: { pinAuthHash } },
    accessToken,
  );
}

export function changeSyncKey(_accountId: string, payload: SyncKeyChangePayload, accessToken?: string | null) {
  return syncFetch<SyncKeyStatus>(
    '/sync/key/change',
    { method: 'POST', body: payload },
    accessToken,
  );
}

export interface ResetSyncVaultResponse {
  ok: boolean;
  wipedVault: boolean;
  browserVaultWiped: boolean;
}

/**
 * 2-step Forgot / Reset Vault flow:
 * 1) Delete the account-level Sync PIN key via `DELETE /api/sync/key?wipeVault=1`.
 * 2) Best-effort wipe Browser's encrypted credentials/autofills via `DELETE <browserApi>/v1/sync/vault`.
 */
export async function resetSyncVault(
  accountId: string,
  accessToken?: string | null,
): Promise<SyncPinResult<ResetSyncVaultResponse>> {
  const accountReset = await syncFetch<{ ok: boolean; wipedVault?: boolean }>(
    '/sync/key?wipeVault=1',
    {
      method: 'DELETE',
      headers: { 'X-Confirm-Vault-Wipe': 'WIPE_MY_SYNC_VAULT' },
    },
    accessToken,
  );
  if (!accountReset.ok) {
    return { ok: false, status: accountReset.status, data: null, error: accountReset.error };
  }

  let browserVaultWiped = false;
  try {
    let bearer = accessToken || '';
    if (!bearer) {
      const auth = await getSyncAccessToken(accountId);
      if (auth.ok && auth.data?.token) bearer = auth.data.token;
    }
    if (bearer) {
      const browserRes = await fetch(browserApiUrl('/v1/sync/vault'), {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'X-Confirm-Vault-Wipe': 'WIPE_MY_SYNC_VAULT',
        },
        cache: 'no-store',
      });
      browserVaultWiped = browserRes.ok || browserRes.status === 404;
      if (browserRes.status === 401 && !accessToken) clearCachedSyncToken();
    }
  } catch {
    browserVaultWiped = false;
  }

  return {
    ok: true,
    status: accountReset.status,
    data: { ok: true, wipedVault: true, browserVaultWiped },
    error: null,
  };
}

/** Creates and uploads a new 6-digit Encryption Sync PIN envelope. */
export async function setupSyncPin(
  accountId: string,
  pin: string,
  accessToken?: string | null,
): Promise<SyncPinResult<SyncKeyStatus>> {
  const envelope = await createSyncKeyEnvelope({ accountId, pin });
  return putSyncKey(accountId, envelope, accessToken);
}

/**
 * Full 7-step Change PIN flow:
 * 1) fetch params  2) derive current keys  3) unlock envelope  4) unwrap masterKey in memory
 * 5) re-wrap exact same masterKey with fresh salt/IV/210k iters  6) POST change  7) clear memory
 */
export async function changeSyncPinFlow(
  accountId: string,
  currentPin: string,
  newPin: string,
  accessToken?: string | null,
): Promise<SyncPinResult<SyncKeyStatus>> {
  const paramsRes = await getSyncKeyParams(accountId, accessToken);
  if (!paramsRes.ok || !paramsRes.data) {
    return { ok: false, status: paramsRes.status, data: null, error: paramsRes.error };
  }

  const iterations = clampKdfIterations(paramsRes.data.kdfIterations);
  const currentDerived = await deriveSyncPinKeys({
    accountId,
    pin: currentPin,
    saltBase64: paramsRes.data.salt,
    iterations,
  });

  const unlockRes = await unlockSyncKey(accountId, currentDerived.pinAuthHash, accessToken);
  if (!unlockRes.ok || !unlockRes.data) {
    return { ok: false, status: unlockRes.status, data: null, error: unlockRes.error };
  }

  const changePayload = await rewrapSyncKeyEnvelope({
    accountId,
    currentPin,
    currentPinAuthHash: currentDerived.pinAuthHash,
    newPin,
    wrappedKey: unlockRes.data.wrappedKey,
    salt: unlockRes.data.salt,
    iv: unlockRes.data.iv,
    kdfIterations: unlockRes.data.kdfIterations,
  });

  return changeSyncKey(accountId, changePayload, accessToken);
}
