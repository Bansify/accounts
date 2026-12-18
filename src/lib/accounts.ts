import { trustedRedirectOrigin } from './trustedOrigins.ts';
/**
 * =============================================================================
 * MULTI-ACCOUNT SESSIONS - Server-Side `HttpOnly` Slots (`a`..`e` / `u/0..4`)
 * =============================================================================
 */

import { api, clearTokens } from './api.ts';
import { BANSIFY_CONFIG } from './config.ts';
import { mePathForAuthuser } from './authuser.ts';

export const MAX_ACCOUNTS = 5;

export interface AccountSummary {
  id: string;
  authuser: number;
  username: string;
  firstName: string;
  lastName: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  accountUrl: string;
  email: string;
  lastUsedAt: string | null;
}

export interface UserProfile {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  email?: string;
  avatar_url?: string | null;
  phone?: string | null;
  phone_number?: string | null;
  recovery_email?: string | null;
  recovery_email_verified?: boolean | null;
  pending_recovery_email?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  has_password?: boolean;
  password_changed_at?: string | null;
  storage_used_bytes?: number | null;
  storage_limit_bytes?: number | null;
  created_at?: string | null;
}

export interface AccountsState {
  activeId: string | null;
  authuser: number;
  accounts: AccountSummary[];
}

export function normalizeAccount(raw: Record<string, unknown> | null | undefined, fallbackIndex = 0): AccountSummary {
  const firstName = String(raw?.firstName ?? raw?.first_name ?? '');
  const lastName = String(raw?.lastName ?? raw?.last_name ?? '');
  const username = String(raw?.username || '');
  const authuser = Number.isInteger(raw?.authuser) ? (raw?.authuser as number) : fallbackIndex;
  return {
    id: String(raw?.id || raw?.slot || ''),
    authuser,
    username,
    firstName,
    lastName,
    first_name: firstName,
    last_name: lastName,
    avatar_url: (raw?.avatarUrl ?? raw?.avatar_url ?? null) as string | null,
    accountUrl: String(raw?.accountUrl || mePathForAuthuser(authuser)),
    email: String(raw?.email || (username ? `${username}@${BANSIFY_CONFIG.APP_DOMAIN}` : '')),
    lastUsedAt: (raw?.lastUsedAt || null) as string | null,
  };
}

export function clearAllAccounts(): void {
  clearTokens();
}

export function addAccountHref(nextUrl = ''): string {
  const q = new URLSearchParams();
  q.set('choose', '1');
  q.set('add', '1');
  if (nextUrl) q.set('next', nextUrl);
  return `/signin?${q.toString()}`;
}

export async function fetchAccounts(): Promise<AccountsState> {
  const res = await api.get<{
    activeId?: string | null;
    authuser?: number;
    accounts?: Record<string, unknown>[];
  }>('/auth/accounts');
  if (!res.ok || !res.data || !Array.isArray(res.data.accounts)) {
    return { activeId: null, authuser: 0, accounts: [] };
  }
  const accounts = res.data.accounts.map((a, idx) => normalizeAccount(a, idx));
  return {
    activeId: res.data.activeId || null,
    authuser: Number.isInteger(res.data.authuser) ? (res.data.authuser as number) : 0,
    accounts,
  };
}

/**
 * Switch active account in 1 request (`POST /api/auth/switch`) using `{ id }` or `{ authuser }`.
 * Returns `{ ok, activeId, authuser, user, accounts }`.
 */
export async function switchToAccount(
  accountOrSelector: number | string | { id?: string; authuser?: number },
): Promise<{
  ok: boolean;
  status?: number;
  code?: string;
  error?: string;
  activeId?: string | null;
  authuser?: number;
  user?: UserProfile | null;
  accounts?: AccountSummary[] | null;
}> {
  const payload: { id?: string; authuser?: number } = {};
  if (typeof accountOrSelector === 'number') {
    payload.authuser = accountOrSelector;
  } else if (typeof accountOrSelector === 'string') {
    if (/^\d+$/.test(accountOrSelector)) {
      payload.authuser = Number.parseInt(accountOrSelector, 10);
    } else {
      payload.id = accountOrSelector;
    }
  } else if (accountOrSelector && typeof accountOrSelector === 'object') {
    if (accountOrSelector.id) payload.id = String(accountOrSelector.id);
    if (Number.isInteger(accountOrSelector.authuser)) payload.authuser = accountOrSelector.authuser;
  }

  if (!payload.id && payload.authuser === undefined) {
    return { ok: false, status: 400, error: 'Invalid account selection.' };
  }

  const res = await api.post<{
    activeId?: string | null;
    authuser?: number;
    user?: UserProfile | null;
    accounts?: Record<string, unknown>[];
    error?: string;
  }>('/auth/switch', payload);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: res.data?.error || '',
      error:
        res.status === 409
          ? 'Session ended for that account. Please sign in again.'
          : res.error || 'Could not switch account.',
    };
  }
  const accounts = Array.isArray(res.data?.accounts)
    ? res.data.accounts.map((a, idx) => normalizeAccount(a, idx))
    : null;
  return {
    ok: true,
    activeId: res.data?.activeId || payload.id || null,
    authuser: Number.isInteger(res.data?.authuser) ? (res.data?.authuser as number) : (payload.authuser ?? 0),
    user: res.data?.user || null,
    accounts,
  };
}

export async function signOutAccount(slotId: string): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  signedOutAll?: boolean;
  activeId?: string | null;
  authuser?: number;
  accounts?: AccountSummary[];
}> {
  const res = await api.post<{
    signedOutAll?: boolean;
    activeId?: string | null;
    authuser?: number;
    accounts?: Record<string, unknown>[];
  }>(`/auth/accounts/${encodeURIComponent(slotId)}/signout`, {});
  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error || 'Could not sign out.' };
  }
  return {
    ok: true,
    signedOutAll: !!res.data?.signedOutAll,
    activeId: res.data?.activeId || null,
    authuser: Number.isInteger(res.data?.authuser) ? (res.data?.authuser as number) : 0,
    accounts: Array.isArray(res.data?.accounts)
      ? res.data.accounts.map((a, idx) => normalizeAccount(a, idx))
      : [],
  };
}

export async function signOutAllAccounts() {
  clearTokens();
  return api.post('/auth/signout', {});
}

export function safeNextUrl(raw: string | null | undefined, fallback = '/u/0/me'): string {
  // eslint-disable-next-line no-control-regex
  if (typeof raw !== 'string' || !raw || /[\\\x00-\x20\x7f]/.test(raw)) return fallback;
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const url = new URL(raw);
    if (trustedRedirectOrigin(url)) return url.toString();
  } catch { /* Invalid URL: use the account dashboard. */ }
  return fallback;
}

export function initialsFor(u: {
  first_name?: string;
  firstName?: string;
  last_name?: string;
  lastName?: string;
  username?: string;
} | null | undefined): string {
  const fn = u?.first_name ?? u?.firstName ?? '';
  const ln = u?.last_name ?? u?.lastName ?? '';
  return `${fn[0] || ''}${ln[0] || ''}`.toUpperCase() || u?.username?.[0]?.toUpperCase() || '?';
}
