/**
 * =============================================================================
 * API HELPER - 100% Cookie-Only Identity + Per-Tab `authuser` Isolation
 * =============================================================================
 * SECURITY INVARIANT:
 *   - ZERO JWTs, refresh tokens, or session credentials in `localStorage` or `sessionStorage`.
 *   - All sessions live exclusively in `HttpOnly; Secure; SameSite=Lax; Domain=.APP_DOMAIN`
 *     cookies managed by the Accounts Worker.
 *   - Whenever the current tab URL is `/u/<n>/...` or carries `?authuser=<n>`, every
 *     API call automatically attaches `X-Bansify-Authuser: <n>` so parallel tabs
 *     (`/u/0/me` and `/u/1/me`) operate completely independently!
 * =============================================================================
 */

import { botToken } from './botCheck.ts';
import { apiUrl } from './config.ts';
import { parsePageAuthuser } from './authuser.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ApiResponse<T = any> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export interface ApiCallOptions {
  method?: string;
  body?: Record<string, unknown> | null;
  token?: string | null;
}

export function getTokens(): Record<string, never> {
  return {};
}

export function clearTokens(): void {
  try {
    sessionStorage.removeItem('gothwad_tokens');
    sessionStorage.removeItem('bansify_tokens');
  } catch { /* sandboxed / private browsing */ }
  try {
    localStorage.removeItem('gothwad_accounts');
    localStorage.removeItem('gothwad_active_account');
    localStorage.removeItem('bansify_accounts');
    localStorage.removeItem('bansify_active_account');
  } catch { /* sandboxed / private browsing */ }
}

clearTokens();

export function buildAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const pageAuthuser = parsePageAuthuser();
  if (
    pageAuthuser !== null &&
    headers['X-Bansify-Authuser'] === undefined &&
    headers['X-Gothwad-Authuser'] === undefined
  ) {
    headers['X-Bansify-Authuser'] = pageAuthuser;
  }
  return headers;
}

/* --------------------------------------------- single-flight cookie refresh */
let refreshPromise: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const res = await fetch(apiUrl('/auth/refresh'), {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: '{}',
  }).catch(() => null);
  return !!(res && res.ok);
}

export function refreshOnce(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function parseJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

const SKIP_REFRESH_PREFIXES = [
  '/auth/google/',
  '/auth/signin',
  '/auth/signup',
  '/auth/refresh',
  '/auth/signout',
  '/auth/switch',
  '/auth/accounts',
];

/**
 * Call Worker API using first-party `HttpOnly` cookies (`credentials: 'include'`).
 * Always returns `{ ok, status, data, error }`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function apiCall<T = any>(
  path: string,
  { method = 'GET', body = null, token = null }: ApiCallOptions = {},
): Promise<ApiResponse<T>> {
  const headers = buildAuthHeaders(body ? { 'Content-Type': 'application/json' } : {});
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const opts: RequestInit = {
    method,
    credentials: 'include',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  };

  let verificationPending = false;
  try {
    if (['/auth/signin', '/auth/signup'].includes(path.split('?')[0])) {
      verificationPending = true;
      const proof = await botToken(path.split('?')[0]);
      verificationPending = false;
      if (proof) opts.body = JSON.stringify({ ...(body || {}), turnstile_token: proof });
    }
    let res = await fetch(apiUrl(path), opts);
    let data = (await parseJson(res)) as (T & { message?: string; error?: string }) | null;

    const canRetryRefresh =
      res.status === 401 &&
      path !== '/auth/me' &&
      !token &&
      !SKIP_REFRESH_PREFIXES.some((prefix) => path.startsWith(prefix));

    if (canRetryRefresh && (await refreshOnce())) {
      res = await fetch(apiUrl(path), opts);
      data = (await parseJson(res)) as (T & { message?: string; error?: string }) | null;
    }

    return {
      ok: res.ok,
      status: res.status,
      data,
      error: res.ok
        ? null
        : (data && (data.message || data.error)) || `Request failed (${res.status})`,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : '';
    return {
      ok: false,
      status: 0,
      data: null,
      error: (verificationPending && errMsg) || 'Cannot reach Accounts. Check your connection and try again.',
    };
  }
}

export const api = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get: <T = any>(path: string, opts?: Omit<ApiCallOptions, 'method' | 'body'>) =>
    apiCall<T>(path, { ...opts, method: 'GET' }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  post: <T = any>(path: string, body?: Record<string, unknown> | null, opts?: Omit<ApiCallOptions, 'method' | 'body'>) =>
    apiCall<T>(path, { ...opts, method: 'POST', body: body ?? null }),
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete: <T = any>(path: string, opts?: Omit<ApiCallOptions, 'method' | 'body'>) =>
    apiCall<T>(path, { ...opts, method: 'DELETE' }),
};
