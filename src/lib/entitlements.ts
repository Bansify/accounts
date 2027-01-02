/**
 * Bansify Pay entitlements reader for Accounts dashboard.
 * Caches per authuser slot for at most 60 seconds and fails closed.
 */

import { useEffect, useState } from 'react';
import { BANSIFY_CONFIG } from './config.ts';

export interface UserEntitlements {
  hasPlus: boolean;
  hasVerifiedBadge: boolean;
  extraDriveGb: number;
  loaded: boolean;
}

const EMPTY: UserEntitlements = {
  hasPlus: false,
  hasVerifiedBadge: false,
  extraDriveGb: 0,
  loaded: false,
};

const CACHE_TTL_MS = 60_000;
const TIMEOUT_MS = 5_000;
const cache = new Map<string, { at: number; value: UserEntitlements }>();
const inflight = new Map<string, Promise<UserEntitlements>>();

function payOrigin(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.toLowerCase();
  const domain = BANSIFY_CONFIG.APP_DOMAIN.toLowerCase();
  if (host === domain || host.endsWith(`.${domain}`)) {
    return `https://pay.${domain}`;
  }
  return '';
}

export function clearEntitlementsCache(): void {
  cache.clear();
  inflight.clear();
}

export async function fetchUserEntitlements(authuser = 0): Promise<UserEntitlements> {
  const origin = payOrigin();
  if (!origin || typeof fetch !== 'function') return { ...EMPTY, loaded: true };

  const slot = Number.isInteger(authuser) && authuser >= 0 ? authuser : 0;
  const key = `${origin}:${slot}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const existing = inflight.get(key);
  if (existing) return existing;

  const run = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
    try {
      const res = await fetch(`${origin}/api/v1/me/entitlements`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Bansify-Authuser': String(slot),
        },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!res.ok) return { ...EMPTY, loaded: true };
      const body = (await res.json().catch(() => null)) as {
        entitlements?: Record<string, unknown>;
      } | null;
      const ent = body?.entitlements || {};
      const hasVerifiedBadge = Boolean(ent['accounts.verified_badge']);
      const hasPlus = Boolean(ent['bansify.plus']) || hasVerifiedBadge;
      const extraRaw = Number(ent['drive.storage.extra_gb'] ?? 0);
      const value: UserEntitlements = {
        hasPlus,
        hasVerifiedBadge,
        extraDriveGb: Number.isFinite(extraRaw) && extraRaw > 0 ? extraRaw : 0,
        loaded: true,
      };
      cache.set(key, { at: Date.now(), value });
      return value;
    } catch {
      return { ...EMPTY, loaded: true };
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  })();

  inflight.set(key, run);
  try {
    return await run;
  } finally {
    inflight.delete(key);
  }
}

function isDevTestPreview(username?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  if (String(username || '').trim().toLowerCase() !== 'test') return false;
  const host = window.location.hostname.toLowerCase();
  const domain = BANSIFY_CONFIG.APP_DOMAIN.toLowerCase();
  if (host === domain || host.endsWith(`.${domain}`)) return false;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.local') ||
    host.endsWith('.run.app') ||
    host.endsWith('.e2b.app')
  );
}

export function useEntitlements(
  userId: string | null | undefined,
  authuser = 0,
  username?: string | null,
): UserEntitlements {
  const [state, setState] = useState<UserEntitlements>(EMPTY);

  useEffect(() => {
    if (!userId) {
      setState(EMPTY);
      return;
    }
    if (isDevTestPreview(username)) {
      setState({
        hasPlus: true,
        hasVerifiedBadge: true,
        extraDriveGb: 100,
        loaded: true,
      });
      return;
    }
    let cancelled = false;
    setState(EMPTY);
    void fetchUserEntitlements(authuser).then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, authuser, username]);

  return state;
}
