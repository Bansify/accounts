/**
 * =============================================================================
 * IDENTITY BOOTSTRAP & PASSWORD RECOVERY ROUTES
 *   - `GET  /auth/me`               -> Single-call user + `authuser` + `accounts`
 *   - `POST /auth/forgot-password`  -> Recovery email dispatch
 *   - `POST /auth/reset-password`   -> Password update + full session revocation
 * =============================================================================
 */

import type { D1Database, Env, ResponseWrapper } from '../types.ts';
import { authQuery } from '../db.ts';
import { apiError, json, readJson } from '../http.ts';
import { hashPassword, randomToken, RESET_TOKEN_TTL_MS, sha256Hex } from '../crypto.ts';
import { clearAllAuthCookies } from '../cookies.ts';
import { fetchProfile, logActivity, lookupAccount, presentUser, sendResetEmail } from '../users.ts';
import { resolveSession } from '../sessions.ts';
import { inspectBrowserAccounts, toPublicAccountSummary } from '../browser-slots.ts';
import { readEdgeMeCache, writeEdgeMeCache } from '../edge-cache.ts';

export async function handleAuthAccountsRoute(
  request: Request,
  db: D1Database,
  env: Env,
  route: string,
  withCors: ResponseWrapper,
): Promise<Response | null> {
  // ----------------------------------------------------------------- /auth/me
  if (route === '/auth/me' && request.method === 'GET') {
    const reqUrl = new URL(request.url);
    const cached = await readEdgeMeCache(request, reqUrl, env);
    if (cached) return withCors(cached);

    const inspected = await inspectBrowserAccounts(request, db, env);
    const session = await resolveSession(request, db, env, inspected);
    if (!session.ok || !session.authUser) {
      return withCors(
        json(
          { authenticated: false },
          401,
          clearAllAuthCookies(request, env).map((c) => ['Set-Cookie', c] as [string, string]),
        ),
      );
    }

    const resolvedSlot =
      (session.slot && inspected.validSlots.find((s) => s.slot === session.slot)) ||
      inspected.validSlots.find((s) => s.userId === session.authUser!.id);
    // Reuse the profile loaded during slot inspection instead of running a duplicate query.
    const profile =
      resolvedSlot && 'profile' in resolvedSlot
        ? resolvedSlot.profile ?? null
        : await authQuery(() => fetchProfile(db, session.authUser!.id));
    const username = profile?.username || session.authUser.username;
    if (!username) {
      return withCors(
        json({ error: 'profile_unavailable', message: 'Account username is missing. Contact support.' }, 503),
      );
    }
    const profileWithUsername = { ...(profile || {}), id: session.authUser.id, username };
    const cookieSet = new Set<string>(session.newCookies || []);

    // Bundle live multi-account switcher metadata right inside `/auth/me` so `/u/<n>/me`
    // boots with 1 single request instead of 2 sequential D1 calls!
    for (const c of inspected.cookiesToSet) cookieSet.add(c);

    const authuser = resolvedSlot ? Math.max(0, inspected.validSlots.indexOf(resolvedSlot)) : 0;

    const body: Record<string, any> = {
      authenticated: true,
      user: presentUser(profileWithUsername, env),
      activeId: resolvedSlot?.slot || session.slot || null,
      authuser,
      accounts: inspected.validSlots.map((s, idx) => toPublicAccountSummary(s, env, idx)),
    };
    if (session.newTokens) {
      body.access_token = session.newTokens.access_token;
      body.refresh_token = session.newTokens.refresh_token;
    } else if (session.accessToken) {
      body.access_token = session.accessToken;
    }

    const headers: [string, string][] = Array.from(cookieSet).map((c) => ['Set-Cookie', c]);
    const response = withCors(json(body, 200, headers));
    await writeEdgeMeCache(request, reqUrl, response, env);
    return response;
  }

  // ---------------------------------------------------- /auth/forgot-password
  if (route === '/auth/forgot-password' && request.method === 'POST') {
    if (env.DEV_MODE !== 'true' && (!env.RESEND_API_KEY || !env.RESEND_FROM)) {
      return withCors(json({ error: 'email_unavailable', message: 'Password recovery email is not configured. Please contact support.' }, 503));
    }
    const body = await readJson(request);
    const rawRecoveryEmail = String(body.recovery_email || '').trim().toLowerCase();
    const identifier = String(body.identifier || body.username || '').trim();
    const genericOk = () =>
      withCors(
        json({
          ok: true,
          message: 'If that account exists and email delivery is available, you will receive a reset link.',
        }),
      );

    const appDomain = (env.APP_DOMAIN || 'bansify.com').toLowerCase();
    const lookupRecoveryEmail =
      rawRecoveryEmail ||
      (identifier.includes('@') && identifier.slice(identifier.lastIndexOf('@') + 1).toLowerCase() !== appDomain
        ? identifier.toLowerCase()
        : '');

    let eligibleProfiles: Array<{ id: string; username: string; recovery_email: string }> = [];

    if (lookupRecoveryEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lookupRecoveryEmail)) return genericOk();
      const rows = await db
        .prepare(
          `SELECT p.id, p.username, p.recovery_email
             FROM users u
             JOIN profiles p ON p.id = u.id
            WHERE LOWER(p.recovery_email) = ?
              AND p.recovery_email_verified = 1
              AND p.recovery_email IS NOT NULL
              AND u.password_hash NOT LIKE '!no-password:%'`,
        )
        .bind(lookupRecoveryEmail)
        .all();
      eligibleProfiles = (rows.results || []).map((row) => ({
        id: String(row.id),
        username: String(row.username),
        recovery_email: String(row.recovery_email),
      }));
    } else {
      if (!identifier) return genericOk();
      const account = await lookupAccount(db, identifier);
      if (!account.exists) return genericOk();
      const eligible = await db
        .prepare(
          `SELECT p.id, p.username, p.recovery_email
             FROM users u
             JOIN profiles p ON p.id = u.id
            WHERE u.id = ?
              AND u.password_hash NOT LIKE '!no-password:%'
              AND p.recovery_email_verified = 1
              AND p.recovery_email IS NOT NULL
            LIMIT 1`,
        )
        .bind(account.userId)
        .first();
      if (eligible?.recovery_email) {
        eligibleProfiles = [
          {
            id: String(eligible.id),
            username: String(eligible.username),
            recovery_email: String(eligible.recovery_email),
          },
        ];
      }
    }

    if (eligibleProfiles.length === 0) return genericOk();

    const hubBase = (env.AUTH_HUB_URL || `https://accounts.${env.APP_DOMAIN}`).replace(/\/+$/, '');
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();
    let devResetLink: string | undefined;
    let devResetToken: string | undefined;

    for (const profile of eligibleProfiles) {
      const rawReset = randomToken();
      const tokenHash = await sha256Hex(rawReset);
      await db
        .prepare(
          `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used, created_at)
           VALUES (?, ?, ?, 0, ?)`,
        )
        .bind(tokenHash, profile.id, expiresAt, nowIso)
        .run();

      const resetLink = `${hubBase}/signin/#type=recovery&access_token=${encodeURIComponent(rawReset)}`;
      const sent = await sendResetEmail(env, profile.recovery_email, resetLink);
      if (env.DEV_MODE === 'true' && !sent && !devResetLink) {
        devResetLink = resetLink;
        devResetToken = rawReset;
      }
    }

    const responsePayload: Record<string, any> = {
      ok: true,
      message: 'If that account exists and email delivery is available, you will receive a reset link.',
    };
    if (devResetLink && devResetToken) {
      responsePayload.dev_reset_link = devResetLink;
      responsePayload.dev_reset_token = devResetToken;
    }
    return withCors(json(responsePayload));
  }

  // ----------------------------------------------------- /auth/reset-password
  if (route === '/auth/reset-password' && request.method === 'POST') {
    const body = await readJson(request);
    const authHeader = request.headers.get('Authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const rawToken = String(bearerToken || body.token || body.reset_token || '').trim();
    const newPassword = String(body.password || '');

    if (!rawToken) return withCors(apiError('Reset token is required'));
    if (newPassword.length < 8) return withCors(apiError('Password must be at least 8 characters'));
    if (newPassword.length > 128) return withCors(apiError('Password must be at most 128 characters'));

    const tokenHash = await sha256Hex(rawToken);
    const nowIso = new Date().toISOString();

    const pending = await db.prepare(
      'SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND used = 0 AND expires_at > ?',
    ).bind(tokenHash, nowIso).first();
    if (!pending?.user_id) return withCors(apiError('Reset link is invalid or has expired.', 400));
    const userId = String(pending.user_id);
    const newHash = await hashPassword(newPassword);
    const applyTime = new Date().toISOString();
    // Randomly salted newHash is this transaction's winner marker. Every subsequent
    // write requires it, so a concurrent loser cannot revoke sessions or consume links.
    const results = await authQuery(() => db.batch([
      db.prepare(`UPDATE users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?
        AND password_hash NOT LIKE '!no-password:%' AND (
          created_passwordless = 0 OR
          EXISTS (SELECT 1 FROM profiles p WHERE p.id = users.id AND p.recovery_email_verified = 1))
        AND EXISTS (SELECT 1 FROM password_reset_tokens WHERE token_hash = ?
          AND user_id = ? AND used = 0 AND expires_at > ?) RETURNING id`)
        .bind(newHash, applyTime, applyTime, userId, tokenHash, userId, applyTime),
      db.prepare(`UPDATE password_reset_tokens SET used = 1 WHERE user_id = ?
        AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`)
        .bind(userId, userId, newHash),
      db.prepare(`DELETE FROM user_sessions WHERE user_id = ?
        AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`)
        .bind(userId, userId, newHash),
      db.prepare(`UPDATE profiles SET recovery_token_jti = NULL WHERE id = ?
        AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)`)
        .bind(userId, userId, newHash),
    ]));
    if (!results[0].results?.length) return withCors(apiError('Reset link is invalid or has expired.', 400));

    await logActivity(
      db,
      userId,
      'password_reset',
      'Password reset via recovery email',
      'All active sessions were signed out',
      request,
    );

    return withCors(json({ ok: true, message: 'Password updated. You can now sign in.' }));
  }

  return null;
}
