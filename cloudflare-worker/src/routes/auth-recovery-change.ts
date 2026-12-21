/** Password-verified, email-confirmed recovery replacement using signed JWT + profile nonce. */
import { confirmAccountCredential } from '../google-proofs.ts';
import type { D1Database, Env, ResponseWrapper } from '../types.ts';
import { apiError, isValidEmail, json, readJson } from '../http.ts';
import { getSigningSecret, randomToken, signJwt, verifyJwt } from '../crypto.ts';
import { resolveSession } from '../sessions.ts';
import { logActivity } from '../users.ts';
import { sendSecurityEmail } from '../security-email.ts';
import { authQuery } from '../db.ts';

export async function handleRecoveryChangeRoute(
  request: Request, db: D1Database, env: Env, route: string, withCors: ResponseWrapper,
): Promise<Response | null> {
  if (request.method !== 'POST') return null;

  if (route === '/auth/recovery-email/request') {
    const session = await resolveSession(request, db, env);
    if (!session.ok || !session.authUser?.sessionId) return withCors(apiError('Please sign in again', 401));
    const respond = (res: Response) => withCors(res, session.newCookies || []);
    const body = await readJson(request);
    const newEmail = String(body.recovery_email || '').trim().toLowerCase();
    const password = String(body.current_password || '');
    if (!isValidEmail(newEmail) || newEmail.length > 254) return respond(apiError('Enter a valid recovery email'));
    const account = await db.prepare(
      `SELECT u.password_hash, p.recovery_email, p.recovery_email_verified FROM users u JOIN profiles p ON p.id = u.id WHERE u.id = ?`,
    ).bind(session.authUser.id).first();
    if (!account || !(await confirmAccountCredential(request, db, env, session.authUser.id, session.authUser.sessionId, password, account.password_hash))) {
      return respond(apiError('Credential verification failed', 400));
    }
    // New password accounts start with an unverified recovery address. Let them verify
    // that existing address in place; only reject it when it is already verified.
    const verifyingExistingAddress = newEmail === account.recovery_email && Number(account.recovery_email_verified) !== 1;
    if (newEmail === account.recovery_email && !verifyingExistingAddress) {
      return respond(apiError('This recovery email is already verified', 400));
    }
    if (!env.RESEND_API_KEY || !env.RESEND_FROM) {
      return respond(json({ error: 'email_unavailable', message: 'Recovery verification email is not configured. Your current recovery email has not changed.' }, 503));
    }
    const jti = randomToken().slice(0, 32);
    const expSec = Math.floor(Date.now() / 1000) + 15 * 60;
    const token = await signJwt({
      typ: 'recovery_email_change',
      jti,
      uid: session.authUser.id,
      sid: session.authUser.sessionId,
      new_email: newEmail,
      prev_email: account.recovery_email ?? null,
      pw: String(account.password_hash).slice(-16),
      exp: expSec,
    }, getSigningSecret(env));

    const stored = await db.prepare(
      `UPDATE profiles SET recovery_token_jti = ?
       WHERE id = ? AND EXISTS (
         SELECT 1 FROM users u JOIN user_sessions s ON s.user_id = u.id
         WHERE u.id = profiles.id AND u.password_hash = ? AND s.id = ?
       ) RETURNING id`,
    ).bind(jti, session.authUser.id, account.password_hash, session.authUser.sessionId).first();
    if (!stored) return respond(apiError('Security state changed. Verify again before retrying.', 409));

    const link = `${env.AUTH_HUB_URL.replace(/\/+$/, '')}/verify-recovery/#token=${encodeURIComponent(token)}`;
    const delivered = await sendSecurityEmail(env, newEmail, 'Verify your Bansify recovery email',
      `Confirm the replacement recovery email for your Bansify Account within 15 minutes:\n\n${link}\n\nIf you did not request this change, ignore this message. Your existing recovery address remains unchanged.`);
    if (!delivered) {
      await db.prepare('UPDATE profiles SET recovery_token_jti = NULL WHERE id = ? AND recovery_token_jti = ?')
        .bind(session.authUser.id, jti).run();
      return respond(json({ error: 'email_unavailable', message: 'Could not send verification. Your current recovery email has not changed.' }, 503));
    }
    await logActivity(db, session.authUser.id, 'recovery_change_requested', 'Recovery verification requested', undefined, request);
    return respond(json({ ok: true, pending: true, message: 'Check the replacement email for a verification link. Your current recovery email stays active until you confirm.' }));
  }

  if (route === '/auth/recovery-email/verify') {
    const body = await readJson(request);
    const token = String(body.token || '').trim();
    const payload = token && token.length <= 2048 ? await verifyJwt(token, getSigningSecret(env)) : null;
    if (!payload || payload.typ !== 'recovery_email_change' || !payload.jti || !payload.uid || !payload.sid || !payload.new_email || !payload.pw) {
      return withCors(apiError('Verification link is invalid or expired', 400));
    }
    const uid = String(payload.uid);
    const sid = String(payload.sid);
    const jti = String(payload.jti);
    const newEmail = String(payload.new_email);
    const prevEmail = payload.prev_email ? String(payload.prev_email) : null;
    const pwSnap = String(payload.pw);
    const now = new Date().toISOString();
    const expiresIso = new Date(Number(payload.exp || 0) * 1000).toISOString();

    const results = await authQuery(() => db.batch([
      db.prepare(
        `UPDATE profiles SET recovery_email = ?, recovery_email_verified = 1, recovery_token_jti = NULL, updated_at = ?
         WHERE id = ? AND recovery_token_jti = ? AND recovery_email IS ?
           AND EXISTS (
             SELECT 1 FROM users u JOIN user_sessions s ON s.user_id = u.id
             WHERE u.id = profiles.id AND s.id = ? AND substr(u.password_hash, -16) = ?
           )
           AND NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
         RETURNING id`,
      ).bind(newEmail, now, uid, jti, prevEmail, sid, pwSnap, jti),
      db.prepare(
        `INSERT OR IGNORE INTO used_nonces (jti, expires_at)
         SELECT ?, ? WHERE EXISTS (
           SELECT 1 FROM profiles WHERE id = ? AND recovery_token_jti IS NULL AND recovery_email = ? AND recovery_email_verified = 1
         )`,
      ).bind(jti, expiresIso, uid, newEmail),
      db.prepare(
        `UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND EXISTS (
           SELECT 1 FROM profiles WHERE id = ? AND recovery_token_jti IS NULL AND recovery_email = ?
         )`,
      ).bind(uid, uid, newEmail),
      db.prepare(`DELETE FROM used_nonces WHERE expires_at <= ?`).bind(now),
    ]));
    const changed = results[0].results?.[0];
    if (!changed) return withCors(apiError('Verification link is invalid or expired', 400));

    const addressChanged = prevEmail !== newEmail;
    const notified = prevEmail && addressChanged
      ? await sendSecurityEmail(env, prevEmail, 'Your Bansify recovery email changed',
        'Your Bansify Account recovery email was replaced after password and destination verification. If you did not authorize this, open Bansify Accounts directly and review your password and signed-in devices.')
      : true;
    await logActivity(db, uid, 'recovery_email_verified', addressChanged ? 'Recovery email changed' : 'Recovery email verified',
      addressChanged
        ? (notified ? 'Replacement address verified; previous address notified when present' : 'Replacement verified; previous-address notification could not be delivered')
        : 'Existing recovery address verified', request);
    return withCors(json({ ok: true, verified: true, notification_sent: notified,
      message: addressChanged
        ? 'Recovery email verified and updated. Existing password-reset links were invalidated.'
        : 'Recovery email verified. Existing password-reset links were invalidated.' }));
  }

  return null;
}
