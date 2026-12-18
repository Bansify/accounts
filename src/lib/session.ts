/** Request-local UI bootstrap: memory only, no persisted identity or credentials. */
import { api } from './api.ts';
import { normalizeAccount } from './accounts.ts';
import type { AccountSummary, UserProfile } from './accounts.ts';
import { parsePageAuthuser } from './authuser.ts';

export interface SessionData {
  authenticated: boolean;
  user: UserProfile | null;
  activeId: string | null;
  authuser: number;
  accounts: AccountSummary[];
  unavailable?: boolean;
}

let bootstrap: { selector: string | null; promise: Promise<SessionData> } | null = null;
const pending = new Map<string | null, Promise<SessionData>>();

function sessionRequest(selector: string | null): Promise<SessionData> {
  if (!pending.has(selector)) {
    const promise = loadSession().finally(() => pending.delete(selector));
    pending.set(selector, promise);
  }
  return pending.get(selector)!;
}

/** Start identity discovery before the dashboard's larger module tree loads. */
export function primeSession(): void {
  if (bootstrap) return;
  const selector = parsePageAuthuser();
  const promise = sessionRequest(selector);
  bootstrap = { selector, promise };
  // The dashboard consumes the same rejection and presents its retry UI.
  promise.catch(() => {});
}

export function getSession(): Promise<SessionData> {
  const selector = parsePageAuthuser();
  const initial = bootstrap;
  bootstrap = null;
  return initial?.selector === selector ? initial.promise : sessionRequest(selector);
}

async function loadSession(): Promise<SessionData> {
  const res = await api.get<{
    authenticated?: boolean;
    user?: UserProfile;
    activeId?: string | null;
    authuser?: number;
    accounts?: Record<string, unknown>[];
  }>('/auth/me');
  if (res.ok && res.data && res.data.authenticated && res.data.user) {
    const accounts = Array.isArray(res.data.accounts)
      ? res.data.accounts.map((a, idx) => normalizeAccount(a, idx))
      : [];
    return {
      authenticated: true,
      user: res.data.user,
      activeId: res.data.activeId || null,
      authuser: Number.isInteger(res.data.authuser) ? (res.data.authuser as number) : 0,
      accounts,
    };
  }
  if (res.status !== 401) {
    throw new Error(res.error || 'Could not check your Bansify session. Please retry.');
  }
  return { authenticated: false, user: null, activeId: null, authuser: 0, accounts: [] };
}
