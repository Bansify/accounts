/** Helper for activating and rotating a specific signed-in browser slot while preserving slot order. */

import {
  ACCOUNTS_COOKIE_NAME,
  type AccountCookieEntry,
  type AccountSlot,
  type D1Database,
  type Env,
  type SlotCredentials,
  type VerifiedBrowserSlot,
} from '../types.ts';
import { authQuery } from '../db.ts';
import { issueSessionAccessToken } from '../crypto.ts';
import {
  decodeSlotCredentials,
  getAccountsCookie,
  getCookie,
  getSlotCookie,
  legacySlotCookieName,
  makeAccountsCookie,
  makeActiveCookie,
  makeCookie,
  makeSlotSessionCookie,
  sessionCookies,
  signAccountsCookieValue,
  slotCookieName,
  verifyAccountsCookieValue,
} from '../cookies.ts';
import { fetchProfile, presentUser } from '../users.ts';
import { rotateSessionRefreshToken, validateCredentialsAgainstDb } from '../sessions.ts';
import { inspectBrowserAccounts, toPublicAccountSummary } from '../browser-slots.ts';

export async function activateBrowserSlot(
  request: Request,
  db: D1Database,
  env: Env,
  targetId: AccountSlot,
): Promise<
  | {
      ok: true;
      activeId: AccountSlot;
      authuser: number;
      user: Record<string, any>;
      accounts: ReturnType<typeof toPublicAccountSummary>[];
      cookies: string[];
    }
  | { ok: false; pruneCookies: string[] }
> {
  const rawTargetCookie = getSlotCookie(request, targetId);
  const targetCreds = decodeSlotCredentials(rawTargetCookie);
  if (!targetCreds) {
    const prune = [makeCookie(request, env, slotCookieName(targetId), '', 0)];
    if (getCookie(request, legacySlotCookieName(targetId)) !== null) {
      prune.push(makeCookie(request, env, legacySlotCookieName(targetId), '', 0));
    }
    return {
      ok: false,
      pruneCookies: prune,
    };
  }

  // Prefer atomic refresh rotation when available; if another tab JUST rotated the slot's
  // refresh token in parallel, fall back to live `validateCredentialsAgainstDb` (`cookieSlot: true`)
  // so valid signed-in accounts NEVER fail with false `409 account_not_signed_in`!
  const rotated = targetCreds.refreshToken
    ? await rotateSessionRefreshToken(db, env, targetCreds.refreshToken, targetCreds.sessionId)
    : null;
  const fallbackValid = rotated
    ? null
    : await validateCredentialsAgainstDb(db, env, { ...targetCreds, cookieSlot: true });

  const resolvedUser = rotated?.user || fallbackValid?.authUser;
  if (!resolvedUser) {
    const pruneCookies: string[] = [makeCookie(request, env, slotCookieName(targetId), '', 0)];
    if (getCookie(request, legacySlotCookieName(targetId)) !== null) {
      pruneCookies.push(makeCookie(request, env, legacySlotCookieName(targetId), '', 0));
    }
    const existingEntries = await verifyAccountsCookieValue(getAccountsCookie(request), env);
    if (existingEntries) {
      const remainingEntries = existingEntries.filter((e) => e.slot !== targetId);
      if (remainingEntries.length > 0) {
        pruneCookies.push(makeAccountsCookie(request, env, await signAccountsCookieValue(remainingEntries, env)));
      } else {
        pruneCookies.push(makeCookie(request, env, ACCOUNTS_COOKIE_NAME, '', 0));
      }
    }
    return { ok: false, pruneCookies };
  }

  const nowIso = new Date().toISOString();
  const profile = await authQuery(() => fetchProfile(db, resolvedUser.id));
  const freshAccess =
    rotated?.access_token ||
    fallbackValid?.accessToken ||
    (await issueSessionAccessToken(env, {
      userId: resolvedUser.id,
      username: resolvedUser.username,
      sessionId: resolvedUser.sessionId,
    }));

  const newTargetCreds: SlotCredentials = {
    accessToken: freshAccess,
    refreshToken: rotated?.refresh_token || targetCreds.refreshToken,
    sessionId: rotated?.session_id || resolvedUser.sessionId || targetCreds.sessionId || '',
    remember: targetCreds.remember ?? true,
  };

  const inspectedOthers = await inspectBrowserAccounts(request, db, env, { excludeSlot: targetId });
  const existingEntries = await verifyAccountsCookieValue(getAccountsCookie(request), env);
  const prevOrder = new Map<AccountSlot, number>();
  (existingEntries || []).forEach((e, idx) => prevOrder.set(e.slot, idx));
  const prevTargetMeta = (existingEntries || []).find((e) => e.slot === targetId);

  const username = String(profile?.username || resolvedUser.username);
  const targetSlotObj: VerifiedBrowserSlot = {
    slot: targetId,
    userId: resolvedUser.id,
    username,
    firstName: String(profile?.first_name || prevTargetMeta?.firstName || ''),
    lastName: String(profile?.last_name || prevTargetMeta?.lastName || ''),
    avatarUrl: profile?.avatar_url ? String(profile.avatar_url) : null,
    addedAt: prevTargetMeta?.addedAt || nowIso,
    lastUsedAt: nowIso,
    creds: newTargetCreds,
    rotated: true,
  };

  // Preserve stable Google-style session order (`0, 1, 2...`) across switches so `/u/0` and `/u/1`
  // never swap positions unexpectedly!
  const allValidSlots: VerifiedBrowserSlot[] = [...inspectedOthers.validSlots, targetSlotObj].sort(
    (a, b) => {
      const ia = prevOrder.get(a.slot);
      const ib = prevOrder.get(b.slot);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return a.slot.localeCompare(b.slot);
    },
  );

  const nextEntries: AccountCookieEntry[] = allValidSlots.map((s) => ({
    slot: s.slot,
    username: s.username,
    firstName: s.firstName,
    lastName: s.lastName,
    addedAt: s.addedAt,
    lastUsedAt: s.lastUsedAt,
  }));

  const otherAuxCookies = inspectedOthers.cookiesToSet.filter(
    (c) => !c.startsWith(`${ACCOUNTS_COOKIE_NAME}=`),
  );
  const cookies: string[] = [
    ...otherAuxCookies,
    ...sessionCookies(request, env, {
      access_token: newTargetCreds.accessToken,
      refresh_token: newTargetCreds.refreshToken,
      session_id: newTargetCreds.sessionId,
      remember: newTargetCreds.remember,
    }),
    makeSlotSessionCookie(request, env, targetId, newTargetCreds),
    makeActiveCookie(request, env, targetId),
    makeAccountsCookie(request, env, await signAccountsCookieValue(nextEntries, env)),
  ];

  const authuser = Math.max(
    0,
    allValidSlots.findIndex((s) => s.slot === targetId),
  );
  const profileWithUsername = { ...(profile || {}), id: resolvedUser.id, username };

  return {
    ok: true,
    activeId: targetId,
    authuser,
    user: presentUser(profileWithUsername, env) || {},
    accounts: allValidSlots.map((s, idx) => toPublicAccountSummary(s, env, idx)),
    cookies,
  };
}
