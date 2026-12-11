/**
 * =============================================================================
 * SESSION ENGINE — Atomic Rotation, Multi-Tab Cookie Resilience & `authuser`
 * =============================================================================
 * Supports Google-style multi-account resolution across:
 *   1. Explicit `?authuser=<0..4|slot|username|email>`, `?u=<0..4>`, or
 *      `X-Bansify-Authuser` header (enables independent `/u/0` & `/u/1` tabs!)
 *   2. Active browser slot cookie (`bansify_active` -> `bansify_sess_<slot>`)
 *   3. Automatic self-healing promotion if `bansify_active` slot was revoked
 *      while other browser slots (`a`..`e`) remain valid in D1
 *   4. Bearer / `bansify_at` + `bansify_rt` fallback (with legacy `gothwad_*` read fallback)
 */

import {
  type AccountSlot,
  type D1Database,
  type Env,
  type SessionUser,
  type SlotCredentials,
} from './types.ts';
import { authQuery } from './db.ts';
import {
  getSigningSecret,
  issueSessionAccessToken,
  randomToken,
  REFRESH_TOKEN_TTL_MS,
  sha256Hex,
  verifyJwt,
} from './crypto.ts';
import {
  decodeSlotCredentials,
  getActiveCookie,
  getLegacyTokenCookies,
  getSlotCookie,
  isAccountSlot,
  makeActiveCookie,
  makeSlotSessionCookie,
  sessionCookies,
} from './cookies.ts';
import { inspectBrowserAccounts, pickMostRecentSlot, selectSlotBySelector } from './browser-slots.ts';

export function extractRequestedAuthuser(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const queryVal = url.searchParams.get('authuser') ?? url.searchParams.get('u');
    if (queryVal !== null && queryVal.trim() !== '') return queryVal.trim();
  } catch {
    // Ignore malformed URL
  }
  const headerVal =
    request.headers.get('X-Bansify-Authuser') ?? request.headers.get('X-Gothwad-Authuser');
  if (headerVal !== null && headerVal.trim() !== '') return headerVal.trim();
  return null;
}

export async function rotateSessionRefreshToken(
  db: D1Database,
  env: Env,
  rawRefreshToken: string,
  fallbackSessionId?: string | null,
): Promise<{
  user: SessionUser;
  access_token: string;
  refresh_token: string;
  session_id: string | null;
} | null> {
  return authQuery(async () => {
    const hash = await sha256Hex(rawRefreshToken);
    const nowIso = new Date().toISOString();
    const newRefresh = randomToken();
    const newRefreshHash = await sha256Hex(newRefresh);
    const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS).toISOString();
    const graceUntil = new Date(Date.now() + 10_000).toISOString();

    const updated = await db
      .prepare(
        `UPDATE user_sessions
            SET prev_token_hash = refresh_token_hash,
                prev_grace_until = ?,
                refresh_token_hash = ?,
                expires_at = ?,
                last_active = ?
          WHERE refresh_token_hash = ?
            AND (expires_at IS NULL OR expires_at > ?)
          RETURNING id, user_id`,
      )
      .bind(graceUntil, newRefreshHash, newExpiresAt, nowIso, hash, nowIso)
      .first();

    if (!updated?.user_id || !updated?.id) return null;

    const userId = String(updated.user_id);
    const sid = String(updated.id) || fallbackSessionId || null;
    const userRow = await db
      .prepare('SELECT id, username FROM users WHERE id = ? LIMIT 1')
      .bind(userId)
      .first();
    if (!userRow?.username) return null;

    const username = String(userRow.username);
    const newAccess = await issueSessionAccessToken(env, { userId, username, sessionId: sid });

    return {
      user: { id: userId, username, sessionId: sid },
      access_token: newAccess,
      refresh_token: newRefresh,
      session_id: sid,
    };
  });
}

export async function validateCredentialsAgainstDb(
  db: D1Database,
  env: Env,
  creds: {
    accessToken?: string | null;
    refreshToken?: string | null;
    sessionId?: string | null;
    remember?: boolean;
    cookieSlot?: boolean;
  },
): Promise<{
  ok: boolean;
  authUser?: SessionUser;
  accessToken?: string;
  rotated?: { access_token: string; refresh_token: string; session_id: string | null };
}> {
  const accessToken = creds.accessToken || '';
  const refreshToken = creds.refreshToken || '';
  const cookieSid = creds.sessionId || null;

  if (!accessToken && !refreshToken) return { ok: false };

  if (accessToken) {
    const payload = await verifyJwt(accessToken, getSigningSecret(env));
    if (payload && payload.token_use === 'session' && payload.sub) {
      const userId = String(payload.sub);
      const tokenSid = payload.sid ? String(payload.sid) : null;
      const verified = await authQuery(async () => {
        // One live DB read still checks both user existence and session revocation.
        const userRow = tokenSid
          ? await db.prepare(
              `SELECT u.id, u.username FROM users u
               JOIN user_sessions s ON s.user_id = u.id
               WHERE u.id = ? AND s.id = ? LIMIT 1`,
            ).bind(userId, tokenSid).first()
          : await db.prepare('SELECT id, username FROM users WHERE id = ? LIMIT 1').bind(userId).first();
        if (!userRow?.username) return null;
        return {
          id: userId,
          username: String(userRow.username),
          sessionId: tokenSid || cookieSid || null,
        };
      });
      if (verified) {
        return { ok: true, authUser: verified, accessToken };
      }
    }
  }

  if (refreshToken) {
    const rotated = await rotateSessionRefreshToken(db, env, refreshToken, cookieSid);
    if (rotated) {
      return {
        ok: true,
        authUser: rotated.user,
        accessToken: rotated.access_token,
        rotated: {
          access_token: rotated.access_token,
          refresh_token: rotated.refresh_token,
          session_id: rotated.session_id,
        },
      };
    }

    const graceUser = await authQuery(async () => {
      const hash = await sha256Hex(refreshToken);
      const nowIso = new Date().toISOString();
      const row = creds.cookieSlot
        ? await db
            .prepare(
              `SELECT s.id AS sid, u.id AS user_id, u.username
                 FROM user_sessions s JOIN users u ON u.id = s.user_id
                WHERE s.prev_token_hash = ?
                  AND (s.expires_at IS NULL OR s.expires_at > ?)
                LIMIT 1`,
            )
            .bind(hash, nowIso)
            .first()
        : await db
            .prepare(
              `SELECT s.id AS sid, u.id AS user_id, u.username
                 FROM user_sessions s JOIN users u ON u.id = s.user_id
                WHERE s.prev_token_hash = ?
                  AND s.prev_grace_until > ?
                  AND (s.expires_at IS NULL OR s.expires_at > ?)
                LIMIT 1`,
            )
            .bind(hash, nowIso, nowIso)
            .first();
      if (!row?.user_id || !row?.username || !row?.sid) return null;
      return { id: String(row.user_id), username: String(row.username), sessionId: String(row.sid) };
    });

    if (graceUser) {
      const freshAccess = await issueSessionAccessToken(env, {
        userId: graceUser.id,
        username: graceUser.username,
        sessionId: graceUser.sessionId,
      });
      return { ok: true, authUser: graceUser, accessToken: freshAccess };
    }
  }

  return { ok: false };
}

export async function resolveSession(
  request: Request,
  db: D1Database,
  env: Env,
  browserState?: Awaited<ReturnType<typeof inspectBrowserAccounts>>,
): Promise<{
  ok: boolean;
  accessToken?: string;
  newCookies?: string[];
  newTokens?: { access_token: string; refresh_token: string };
  authUser?: SessionUser;
  slot?: AccountSlot;
  authuser?: number;
}> {
  const authHeader = request.headers.get('Authorization') || '';
  const headerAccess = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerRefresh = (request.headers.get('X-Bansify-Refresh') || request.headers.get('X-Gothwad-Refresh') || '').trim();

  if (!headerAccess && !headerRefresh && browserState) {
    // /auth/me already inspected every slot. Reuse that request-local result;
    // never validate or rotate the same credentials twice during bootstrap.
    const slots = browserState.validSlots;
    if (slots.length === 0) return { ok: false };
    const selector = extractRequestedAuthuser(request);
    const active = getActiveCookie(request);
    const chosen = selector !== null
      ? selectSlotBySelector(slots, selector, env) || slots[0]
      : slots.find((s) => s.slot === active) || pickMostRecentSlot(slots);
    const cookies = [...browserState.cookiesToSet];
    const healed = selector === null && chosen.slot !== active;
    if (healed) cookies.push(makeActiveCookie(request, env, chosen.slot));
    if (selector === null && (chosen.rotated || healed)) {
      cookies.push(...sessionCookies(request, env, {
        access_token: chosen.creds.accessToken,
        refresh_token: chosen.creds.refreshToken,
        session_id: chosen.creds.sessionId,
        remember: chosen.creds.remember,
      }));
    }
    return {
      ok: true,
      slot: chosen.slot,
      authuser: slots.indexOf(chosen),
      accessToken: chosen.creds.accessToken,
      authUser: { id: chosen.userId, username: chosen.username, sessionId: chosen.creds.sessionId || null },
      newCookies: cookies,
      ...(selector === null && chosen.rotated ? { newTokens: {
        access_token: chosen.creds.accessToken, refresh_token: chosen.creds.refreshToken,
      } } : {}),
    };
  }

  if (!headerAccess && !headerRefresh) {
    const requestedSelector = extractRequestedAuthuser(request);
    if (requestedSelector !== null) {
      const inspected = await inspectBrowserAccounts(request, db, env);
      if (inspected.validSlots.length > 0) {
        const matched = selectSlotBySelector(inspected.validSlots, requestedSelector, env);
        const chosen = matched || inspected.validSlots[0];
        const chosenIndex = inspected.validSlots.indexOf(chosen);
        return {
          ok: true,
          slot: chosen.slot,
          authuser: chosenIndex >= 0 ? chosenIndex : 0,
          accessToken: chosen.creds.accessToken,
          authUser: {
            id: chosen.userId,
            username: chosen.username,
            sessionId: chosen.creds.sessionId || null,
          },
          newCookies: inspected.cookiesToSet.length > 0 ? inspected.cookiesToSet : undefined,
        };
      }
    }

    const rawActive = getActiveCookie(request);
    if (isAccountSlot(rawActive)) {
      const slotCreds = decodeSlotCredentials(getSlotCookie(request, rawActive));
      if (slotCreds) {
        const slotCheck = await validateCredentialsAgainstDb(db, env, {
          ...slotCreds,
          cookieSlot: true,
        });
        if (slotCheck.ok && slotCheck.authUser) {
          if (slotCheck.rotated) {
            const newTokens = {
              access_token: slotCheck.rotated.access_token,
              refresh_token: slotCheck.rotated.refresh_token,
            };
            const updatedSlotCreds: SlotCredentials = {
              accessToken: slotCheck.rotated.access_token,
              refreshToken: slotCheck.rotated.refresh_token,
              sessionId: slotCheck.rotated.session_id || slotCreds.sessionId,
              remember: slotCreds.remember,
            };
            return {
              ok: true,
              slot: rawActive,
              accessToken: slotCheck.rotated.access_token,
              authUser: slotCheck.authUser,
              newTokens,
              newCookies: [
                ...sessionCookies(request, env, {
                  access_token: newTokens.access_token,
                  refresh_token: newTokens.refresh_token,
                  session_id: slotCheck.rotated.session_id,
                  remember: slotCreds.remember,
                }),
                makeSlotSessionCookie(request, env, rawActive, updatedSlotCreds),
              ],
            };
          }
          return {
            ok: true,
            slot: rawActive,
            accessToken: slotCheck.accessToken,
            authUser: slotCheck.authUser,
          };
        }
      }

      // Active slot cookie expired/revoked — heal automatically if another slot is still alive!
      const healed = await inspectBrowserAccounts(request, db, env);
      if (healed.validSlots.length > 0) {
        const nextSlot = pickMostRecentSlot(healed.validSlots);
        const nextIndex = healed.validSlots.indexOf(nextSlot);
        return {
          ok: true,
          slot: nextSlot.slot,
          authuser: nextIndex >= 0 ? nextIndex : 0,
          accessToken: nextSlot.creds.accessToken,
          authUser: {
            id: nextSlot.userId,
            username: nextSlot.username,
            sessionId: nextSlot.creds.sessionId || null,
          },
          newCookies: [
            ...healed.cookiesToSet,
            makeActiveCookie(request, env, nextSlot.slot),
            ...sessionCookies(request, env, {
              access_token: nextSlot.creds.accessToken,
              refresh_token: nextSlot.creds.refreshToken,
              session_id: nextSlot.creds.sessionId,
              remember: nextSlot.creds.remember,
            }),
          ],
        };
      }
      return { ok: false };
    }
  }

  const legacyCookies = getLegacyTokenCookies(request);
  const accessToken = headerAccess || legacyCookies.at;
  const refreshToken = headerRefresh || legacyCookies.rt;
  const cookieSid = legacyCookies.sid;
  const isCookieCall = !headerAccess && !headerRefresh;

  const fallbackCheck = await validateCredentialsAgainstDb(db, env, {
    accessToken,
    refreshToken,
    sessionId: cookieSid,
    remember: true,
    cookieSlot: isCookieCall,
  });

  if (fallbackCheck.ok && fallbackCheck.authUser) {
    if (fallbackCheck.rotated) {
      const newTokens = {
        access_token: fallbackCheck.rotated.access_token,
        refresh_token: fallbackCheck.rotated.refresh_token,
      };
      return {
        ok: true,
        accessToken: fallbackCheck.rotated.access_token,
        authUser: fallbackCheck.authUser,
        newTokens,
        newCookies: sessionCookies(request, env, {
          access_token: newTokens.access_token,
          refresh_token: newTokens.refresh_token,
          session_id: fallbackCheck.rotated.session_id,
          remember: true,
        }),
      };
    }
    return {
      ok: true,
      accessToken: fallbackCheck.accessToken,
      authUser: fallbackCheck.authUser,
    };
  }

  return { ok: false };
}
