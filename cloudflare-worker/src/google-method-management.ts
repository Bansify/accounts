/** Private single Google method listing and atomic unlink with credential rotation. */
import type { D1Database, Env, ResponseWrapper } from './types.ts';
import { json, readJson } from './http.ts';
import { resolveSession } from './sessions.ts';
import { confirmAccountCredential, hasPassword, NO_PASSWORD_PREFIX } from './google-proofs.ts';
import { hashPassword } from './crypto.ts';
import { googleMethods, GOOGLE_METHOD_LIMIT, notifyGoogleChange } from './google-methods.ts';
import { fetchProfile, presentUser } from './users.ts';

export async function manageGoogleMethods(
  request: Request,
  db: D1Database,
  env: Env,
  route: string,
  wrap: ResponseWrapper,
): Promise<Response | null> {
  if (!((route === '/auth/google/links' && request.method === 'GET') || (route === '/auth/google/unlink' && request.method === 'POST'))) {
    return null;
  }
  const session = await resolveSession(request, db, env);
  if (!session.ok || !session.authUser?.sessionId) return wrap(json({ error: 'unauthorized' }, 401));
  const respond = (res: Response) => wrap(res, session.newCookies || []);
  const userId = session.authUser.id;
  const sid = session.authUser.sessionId;
  const account = await db
    .prepare('SELECT u.password_hash, u.google_sub, u.google_email, p.recovery_email FROM users u JOIN profiles p ON p.id = u.id WHERE u.id = ?')
    .bind(userId)
    .first();
  if (!account) return respond(json({ error: 'unauthorized' }, 401));

  const previous = await googleMethods(db, userId);
  const passwordSet = hasPassword(account.password_hash);

  if (request.method === 'GET') {
    return respond(
      json({
        ok: true,
        user_id: userId,
        links: previous.map((row) => ({
          ...row,
          is_recovery: String(row.email).toLowerCase() === String(account.recovery_email || '').toLowerCase(),
        })),
        limit: GOOGLE_METHOD_LIMIT,
        has_password: passwordSet,
        can_remove_last: passwordSet,
      }),
    );
  }

  const body = await readJson(request);
  if (body.expected_user_id && body.expected_user_id !== userId) return respond(json({ error: 'account_changed' }, 409));
  const method = previous.find((row) => row.id === body.id);
  if (!method) return respond(json({ error: 'method_not_found' }, 404));
  if (!passwordSet) {
    return respond(json({ error: 'last_google_method', message: 'Add a password before removing your Google sign-in method.' }, 409));
  }

  const password = String(body.current_password || '');
  if (!(await confirmAccountCredential(request, db, env, userId, sid, password, account.password_hash))) {
    return respond(json({ error: 'reauthentication_required', message: 'Verify your current account again.' }, 400));
  }

  // Rotate password salt on unlink so old Google/OAuth credential bindings are invalidated.
  const rotated = passwordSet ? await hashPassword(password) : NO_PASSWORD_PREFIX + crypto.randomUUID();
  const won = 'EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)';
  const marker = [userId, rotated];
  const now = new Date().toISOString();

  const results = await db.batch([
    db
      .prepare(
        `UPDATE users SET password_hash = ?, google_sub = NULL, google_email = NULL, updated_at = ?
         WHERE id = ? AND password_hash = ? AND google_sub IS NOT NULL
           AND EXISTS (SELECT 1 FROM user_sessions WHERE id = ? AND user_id = ?)
         RETURNING id`,
      )
      .bind(rotated, now, userId, account.password_hash, sid, userId),
    db.prepare(`DELETE FROM user_sessions WHERE user_id = ? AND id <> ? AND (${won})`).bind(userId, sid, ...marker),
    db.prepare(`UPDATE profiles SET recovery_token_jti = NULL WHERE id = ? AND (${won})`).bind(userId, ...marker),
    db.prepare(`UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND (${won})`).bind(userId, ...marker),
  ]);

  if (!results[0].results?.length) {
    return respond(json({ error: 'security_state_changed', message: 'Security state changed. Verify again before retrying.' }, 409));
  }
  const sent = await notifyGoogleChange(db, env, userId, 'removed', String(method.email), [String(method.email)], request);
  return respond(
    json({ ok: true, notification_sent: sent, user: presentUser(await fetchProfile(db, userId), env) }),
  );
}
