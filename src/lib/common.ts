/**
 * =============================================================================
 * COMMON HELPERS - shared UI + Google-style `authuser` auth logic
 * =============================================================================
 */

import { clearTokens } from './api.ts';
import { clearCachedSyncToken } from './syncPinApi.ts';
import {
  fetchAccounts,
  switchToAccount,
  signOutAccount,
  signOutAllAccounts,
  safeNextUrl,
} from './accounts.ts';
import type { AccountsState, UserProfile } from './accounts.ts';
import { getSession } from './session.ts';
import type { SessionData } from './session.ts';
import { isInternalAccountHubPath, mePathForAuthuser } from './authuser.ts';

export { getSession } from './session.ts';

export type ToastType = 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

type ToastListener = (item: ToastItem) => void;
const toastListeners = new Set<ToastListener>();
let nextToastId = 1;

export function onToast(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => toastListeners.delete(listener);
}

export function toast(message: string, type: ToastType = 'success'): void {
  if (typeof document !== 'undefined') {
    const inline = document.getElementById('modal-error');
    if (type === 'error' && inline) {
      inline.textContent = message;
      inline.hidden = false;
      inline.focus?.();
      return;
    }
    const status = document.getElementById('page-status');
    if (status) {
      status.textContent = message;
      status.hidden = false;
      status.setAttribute('role', type === 'error' ? 'alert' : 'status');
      status.dataset.kind = type;
      return;
    }
  }
  const item: ToastItem = { id: nextToastId++, message, type };
  for (const listener of toastListeners) listener(item);
}

export function escapeHtml(str: unknown): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return String(str ?? '').replace(/[&<>"']/g, (c) => map[c] || c);
}

export function carryQueryToAuthHref(basePath: string, search = typeof location !== 'undefined' ? location.search : ''): string {
  const cur = new URLSearchParams(search);
  const next = cur.get('next');
  const add = cur.get('add');
  const choose = cur.get('choose');
  const authuser = cur.get('authuser') ?? cur.get('u');
  if (!next && !add && !choose && !authuser) return basePath;
  const origin = typeof location !== 'undefined' ? location.origin : 'https://accounts.bansify.com';
  const url = new URL(basePath, origin);
  if (next) url.searchParams.set('next', next);
  if (add === '1') url.searchParams.set('add', '1');
  if (choose === '1') url.searchParams.set('choose', '1');
  if (authuser) url.searchParams.set('authuser', authuser);
  return url.pathname + url.search;
}

export interface RedirectAuthResult {
  authenticated: boolean;
  user: UserProfile | null;
  showChooser: boolean;
  accountsState?: AccountsState;
  redirectTo?: string;
  unavailable?: boolean;
}

export async function redirectIfAuthed(): Promise<RedirectAuthResult> {
  const params = new URLSearchParams(location.search);
  const add = params.get('add') === '1';
  const form = params.get('form') === '1';
  const choose = params.get('choose') === '1';
  const next = params.get('next') || '';
  const requestedAuthuser = params.get('authuser') ?? params.get('u');
  const isOAuth = /\/oauth\/authorize/i.test(next);

  if (add || form) {
    return { authenticated: false, user: null, showChooser: false };
  }

  if (requestedAuthuser !== null && !choose && !isOAuth) {
    const sw = await switchToAccount(requestedAuthuser);
    if (sw.ok) {
      const dest =
        isInternalAccountHubPath(next) || !next
          ? mePathForAuthuser(sw.authuser ?? 0)
          : safeNextUrl(next, mePathForAuthuser(sw.authuser ?? 0));
      location.href = dest;
      return { authenticated: true, user: sw.user ?? null, showChooser: false, redirectTo: dest };
    }
  }

  if (choose || isOAuth) {
    const state = await fetchAccounts();
    if (state.accounts.length >= 1) {
      return { authenticated: false, user: null, showChooser: true, accountsState: state };
    }
    return { authenticated: false, user: null, showChooser: false };
  }

  const session: SessionData = await getSession().catch(() => ({
    authenticated: false,
    user: null,
    activeId: null,
    authuser: 0,
    accounts: [],
    unavailable: true,
  }));
  if (session.authenticated) {
    const fallback = mePathForAuthuser(session.authuser);
    const dest = isInternalAccountHubPath(next) || !next ? fallback : safeNextUrl(next, fallback);
    location.href = dest;
    return { ...session, showChooser: false, redirectTo: dest };
  }
  return { ...session, showChooser: false };
}

/** Sign out ONLY the active/current-tab slot (or all accounts when `{ all: true }`). */
export async function signOut({ all = false, slotId = null }: { all?: boolean; slotId?: string | null } = {}): Promise<void> {
  clearCachedSyncToken();
  if (all) {
    await signOutAllAccounts();
    clearTokens();
    location.href = '/signin';
    return;
  }

  const targetSlot = slotId || (await fetchAccounts()).activeId;
  if (targetSlot) {
    const out = await signOutAccount(targetSlot);
    clearTokens();
    if (out.ok && !out.signedOutAll) {
      location.href = mePathForAuthuser(out.authuser || 0);
      return;
    }
    location.href = '/signin?choose=1';
    return;
  }

  await signOutAllAccounts();
  clearTokens();
  location.href = '/signin';
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
