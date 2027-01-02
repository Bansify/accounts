/**
 * =============================================================================
 * GOOGLE-GRADE MULTI-ACCOUNT SWITCHER ROUTES
 *   - `GET  /auth/accounts`              -> Ordered `accounts` (`authuser: 0..9`)
 *   - `POST /auth/switch`                -> Switch by `{ id }` OR `{ authuser }`
 *   - `GET  /auth/switch?authuser=&next=`-> First-party top-level cross-app jump
 *   - `POST /auth/accounts/:id/signout`  -> Single-slot signout without wiping all
 * =============================================================================
 */

import {
  ACCOUNTS_COOKIE_NAME,
  type AccountCookieEntry,
  type AccountSlot,
  type D1Database,
  type Env,
  type ResponseWrapper,
} from '../types.ts';
import { authQuery } from '../db.ts';
import { json, readJson } from '../http.ts';
import { sha256Hex } from '../crypto.ts';
import {
  clearAllAuthCookies,
  decodeSlotCredentials,
  getActiveCookie,
  getCookie,
  getLegacyTokenCookies,
  getSlotCookie,
  isAccountSlot,
  legacySlotCookieName,
  makeAccountsCookie,
  makeActiveCookie,
  makeCookie,
  resolveSafeRedirectTarget,
  sessionCookies,
  signAccountsCookieValue,
  slotCookieName,
  verifyCsrfOrigin,
} from '../cookies.ts';
import {
  inspectBrowserAccounts,
  pickMostRecentSlot,
  selectSlotBySelector,
  toPublicAccountSummary,
} from '../browser-slots.ts';
import { activateBrowserSlot } from './auth-switch-slot.ts';

export async function handleAuthSwitchRoute(
  request: Request,
  url: URL,
  db: D1Database,
  env: Env,
  route: string,
  withCors: ResponseWrapper,
): Promise<Response | null> {
  // ----------------------------------------------------------- /auth/accounts
  if (route === '/auth/accounts' && request.method === 'GET') {
    const inspected = await inspectBrowserAccounts(request, db, env);
    if (inspected.validSlots.length === 0) {
      return withCors(
        json(
          { authenticated: false },
          401,
          clearAllAuthCookies(request, env).map((c) => ['Set-Cookie', c] as [string, string]),
        ),
      );
    }

    const requestedActive = getActiveCookie(request);
    let activeSlotInfo = inspected.validSlots.find((s) => s.slot === requestedActive);
    const cookies = [...inspected.cookiesToSet];

    if (!activeSlotInfo) {
      activeSlotInfo = pickMostRecentSlot(inspected.validSlots);
      cookies.push(makeActiveCookie(request, env, activeSlotInfo.slot));
      cookies.push(
        ...sessionCookies(request, env, {
          access_token: activeSlotInfo.creds.accessToken,
          refresh_token: activeSlotInfo.creds.refreshToken,
          session_id: activeSlotInfo.creds.sessionId,
          remember: activeSlotInfo.creds.remember,
        }),
      );
    } else if (activeSlotInfo.rotated) {
      cookies.push(
        ...sessionCookies(request, env, {
          access_token: activeSlotInfo.creds.accessToken,
          refresh_token: activeSlotInfo.creds.refreshToken,
          session_id: activeSlotInfo.creds.sessionId,
          remember: activeSlotInfo.creds.remember,
        }),
      );
    }

    const authuser = Math.max(0, inspected.validSlots.indexOf(activeSlotInfo));
    return withCors(
      json(
        {
          activeId: activeSlotInfo.slot,
          authuser,
          accounts: inspected.validSlots.map((s, idx) => toPublicAccountSummary(s, env, idx)),
        },
        200,
        cookies.map((c) => ['Set-Cookie', c] as [string, string]),
      ),
    );
  }

  // -------------------------- GET /auth/switch?authuser=<n>&next=<trustedUrl>
  if (route === '/auth/switch' && request.method === 'GET') {
    const secFetchSite = (request.headers.get('Sec-Fetch-Site') || '').trim().toLowerCase();
    if (secFetchSite === 'cross-site') {
      return withCors(json({ error: 'csrf_rejected', message: 'Cross-site navigation rejected' }, 403));
    }

    const selector = (
      url.searchParams.get('authuser') ??
      url.searchParams.get('u') ??
      url.searchParams.get('id') ??
      ''
    ).trim();
    const safeDest = resolveSafeRedirectTarget(url.searchParams.get('next'), request, env);
    if (!selector) {
      return Response.redirect(safeDest, 302);
    }

    const inspected = await inspectBrowserAccounts(request, db, env);
    const chosen = selectSlotBySelector(inspected.validSlots, selector, env);
    if (!chosen) {
      const signinUrl = new URL(`${(env.AUTH_HUB_URL || url.origin).replace(/\/+$/, '')}/signin`);
      signinUrl.searchParams.set('choose', '1');
      signinUrl.searchParams.set('next', safeDest);
      return Response.redirect(signinUrl.toString(), 302);
    }

    const switched = await activateBrowserSlot(request, db, env, chosen.slot);
    if (!switched.ok) {
      const signinUrl = new URL(`${(env.AUTH_HUB_URL || url.origin).replace(/\/+$/, '')}/signin`);
      signinUrl.searchParams.set('next', safeDest);
      return Response.redirect(signinUrl.toString(), 302);
    }

    const headers = new Headers({ Location: safeDest, 'Cache-Control': 'no-store' });
    for (const c of switched.cookies) headers.append('Set-Cookie', c);
    return new Response(null, { status: 302, headers });
  }

  // ------------------------------------------------------- POST /auth/switch
  if (route === '/auth/switch' && request.method === 'POST') {
    if (!verifyCsrfOrigin(request, env, { requireHeader: true })) {
      return withCors(json({ error: 'csrf_rejected', message: 'Cross-site request rejected' }, 403));
    }

    const body = await readJson(request);
    let targetId: AccountSlot | null = null;

    if (body.id !== undefined && body.id !== null && String(body.id).trim() !== '') {
      const candidate = String(body.id).trim();
      if (!isAccountSlot(candidate)) {
        return withCors(json({ error: 'invalid_account_id', message: 'Invalid account slot' }, 400));
      }
      targetId = candidate;
    } else if (body.authuser !== undefined && body.authuser !== null && String(body.authuser).trim() !== '') {
      const inspected = await inspectBrowserAccounts(request, db, env);
      const found = selectSlotBySelector(inspected.validSlots, String(body.authuser), env);
      if (!found) {
        return withCors(json({ error: 'account_not_signed_in' }, 409));
      }
      targetId = found.slot;
    } else {
      return withCors(json({ error: 'invalid_account_id', message: 'Invalid account slot' }, 400));
    }

    const switched = await activateBrowserSlot(request, db, env, targetId);
    if (!switched.ok) {
      return withCors(
        json(
          { error: 'account_not_signed_in' },
          409,
          switched.pruneCookies.map((c) => ['Set-Cookie', c] as [string, string]),
        ),
      );
    }

    return withCors(
      json(
        {
          ok: true,
          activeId: switched.activeId,
          authuser: switched.authuser,
          user: switched.user,
          accounts: switched.accounts,
        },
        200,
        switched.cookies.map((c) => ['Set-Cookie', c] as [string, string]),
      ),
    );
  }

  // ----------------------------------------- POST /auth/accounts/:id/signout
  if (route.startsWith('/auth/accounts/') && route.endsWith('/signout') && request.method === 'POST') {
    if (!verifyCsrfOrigin(request, env, { requireHeader: true })) {
      return withCors(json({ error: 'csrf_rejected', message: 'Cross-site request rejected' }, 403));
    }

    const slotParam = route.slice('/auth/accounts/'.length, -'/signout'.length);
    if (!isAccountSlot(slotParam)) {
      return withCors(json({ error: 'invalid_account_id', message: 'Invalid account slot' }, 400));
    }

    const rawTargetSlot = getSlotCookie(request, slotParam);
    const targetCreds = decodeSlotCredentials(rawTargetSlot);
    const currentActive = getActiveCookie(request);
    const legacyTokens = getLegacyTokenCookies(request);
    const isLegacySingleSlot =
      !targetCreds &&
      slotParam === 'a' &&
      !isAccountSlot(currentActive) &&
      (legacyTokens.at || legacyTokens.rt);

    const rtToRevoke = targetCreds?.refreshToken || (isLegacySingleSlot ? legacyTokens.rt : null);
    const sidToRevoke = targetCreds?.sessionId || (isLegacySingleSlot ? legacyTokens.sid : null);

    if (sidToRevoke) {
      await authQuery(() =>
        db.prepare('DELETE FROM user_sessions WHERE id = ?').bind(sidToRevoke).run(),
      );
    } else if (rtToRevoke) {
      const rtHash = await sha256Hex(rtToRevoke);
      await authQuery(() =>
        db.prepare('DELETE FROM user_sessions WHERE refresh_token_hash = ? OR prev_token_hash = ?').bind(rtHash, rtHash).run(),
      );
    }

    const remaining = await inspectBrowserAccounts(request, db, env, { excludeSlot: slotParam });
    if (remaining.validSlots.length === 0) {
      const clearList = [
        ...clearAllAuthCookies(request, env),
        makeCookie(request, env, slotCookieName(slotParam), '', 0),
      ];
      const deduped = Array.from(new Set(clearList));
      return withCors(
        json(
          { ok: true, signedOutAll: true, activeId: null, authuser: null, accounts: [] },
          200,
          deduped.map((c) => ['Set-Cookie', c] as [string, string]),
        ),
      );
    }

    const stillActive =
      currentActive && currentActive !== slotParam
        ? remaining.validSlots.find((s) => s.slot === currentActive)
        : undefined;
    const nextActive = stillActive || pickMostRecentSlot(remaining.validSlots);
    const authuser = Math.max(0, remaining.validSlots.indexOf(nextActive));

    const nextEntries: AccountCookieEntry[] = remaining.validSlots.map((s) => ({
      slot: s.slot,
      username: s.username,
      firstName: s.firstName,
      lastName: s.lastName,
      addedAt: s.addedAt,
      lastUsedAt: s.lastUsedAt,
    }));

    const remAuxCookies = remaining.cookiesToSet.filter((c) => !c.startsWith(`${ACCOUNTS_COOKIE_NAME}=`));
    const outCookies: string[] = [
      ...remAuxCookies,
      makeCookie(request, env, slotCookieName(slotParam), '', 0),
      ...(getCookie(request, legacySlotCookieName(slotParam)) !== null
        ? [makeCookie(request, env, legacySlotCookieName(slotParam), '', 0)]
        : []),
      makeActiveCookie(request, env, nextActive.slot),
      ...sessionCookies(request, env, {
        access_token: nextActive.creds.accessToken,
        refresh_token: nextActive.creds.refreshToken,
        session_id: nextActive.creds.sessionId,
        remember: nextActive.creds.remember,
      }),
      makeAccountsCookie(request, env, await signAccountsCookieValue(nextEntries, env)),
    ];

    return withCors(
      json(
        {
          ok: true,
          signedOutAll: false,
          activeId: nextActive.slot,
          authuser,
          accounts: remaining.validSlots.map((s, idx) => toPublicAccountSummary(s, env, idx)),
        },
        200,
        outCookies.map((c) => ['Set-Cookie', c] as [string, string]),
      ),
    );
  }

  return null;
}
