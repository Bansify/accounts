/** Browser-only signed Google proof cookies and single-use security reauthentication. */
import type { D1Database, Env } from './types.ts';
import { getCookie } from './cookies.ts';
import { getSigningSecret, signJwt, verifyJwt, verifyPassword } from './crypto.ts';

// This marker is not a password or a password hash. It cannot pass verifyPassword.
export const NO_PASSWORD_PREFIX = '!no-password:';
export const hasPassword = (hash: string) => !String(hash).startsWith(NO_PASSWORD_PREFIX);
export const googleCookieName = (kind: string) => `bansify_google_${kind}`;
export const legacyGoogleCookieName = (kind: string) => `gothwad_google_${kind}`;

export function googleCookie(env: Env, kind: string, value: string, seconds = 600) {
  const secure = new URL(env.AUTH_HUB_URL).protocol === 'https:' ? '; Secure' : '';
  // Host-only intentionally: these are upstream handshake proofs, NOT parent-domain SSO cookies.
  return `${googleCookieName(kind)}=${value}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${seconds}`;
}

export type GoogleTicket = {
  jti: string;
  purpose: 'auth' | 'reauth';
  subject: string;
  provider_email: string;
  authoritative: boolean;
  first_name: string;
  last_name: string;
  user_id: string | null;
  session_id: string | null;
  password_snapshot: string | null;
  add_mode: boolean;
  remember_me: boolean;
  next_url: string;
  expires_at: string;
};

export async function signGoogleProof(
  env: Env,
  payload: Record<string, any>,
  ttlSeconds = 300,
): Promise<string> {
  return signJwt(
    { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds },
    getSigningSecret(env),
  );
}

export async function googleTicket(
  request: Request,
  db: D1Database,
  env: Env,
  purpose: 'auth' | 'reauth' = 'auth',
): Promise<GoogleTicket | null> {
  const kind = purpose === 'auth' ? 'pending' : 'reauth';
  const token = getCookie(request, googleCookieName(kind)) ?? getCookie(request, legacyGoogleCookieName(kind)) ?? '';
  if (!token || token.length > 4096) return null;
  const payload = await verifyJwt(token, getSigningSecret(env));
  const expectedTyp = purpose === 'auth' ? 'google_pending' : 'google_reauth';
  if (!payload || payload.typ !== expectedTyp || !payload.jti || !payload.sub) return null;

  const jti = String(payload.jti);
  const used = await db.prepare('SELECT 1 FROM used_nonces WHERE jti = ? LIMIT 1').bind(jti).first();
  if (used) return null;

  if (purpose === 'reauth') {
    const uid = String(payload.uid || '');
    const sid = String(payload.sid || '');
    const pw = String(payload.pw || '');
    const sub = String(payload.sub || '');
    if (!uid || !sid || !pw) return null;
    const live = await db
      .prepare(
        `SELECT u.id FROM users u
         JOIN user_sessions s ON s.user_id = u.id
         WHERE u.id = ? AND s.id = ? AND u.password_hash = ? AND u.google_sub = ?
         LIMIT 1`,
      )
      .bind(uid, sid, pw, sub)
      .first();
    if (!live) return null;
  }

  return {
    jti,
    purpose,
    subject: String(payload.sub),
    provider_email: String(payload.email || ''),
    authoritative: Boolean(payload.authoritative),
    first_name: String(payload.first_name || ''),
    last_name: String(payload.last_name || ''),
    user_id: payload.uid ? String(payload.uid) : null,
    session_id: payload.sid ? String(payload.sid) : null,
    password_snapshot: payload.pw ? String(payload.pw) : null,
    add_mode: Boolean(payload.add_mode),
    remember_me: payload.remember_me !== false,
    next_url: String(payload.next_url || ''),
    expires_at: new Date(Number(payload.exp || 0) * 1000).toISOString(),
  };
}

export async function confirmAccountCredential(
  request: Request,
  db: D1Database,
  env: Env,
  userId: string,
  sid: string,
  password: string,
  hash: string,
): Promise<boolean> {
  if (hasPassword(hash)) return !!password && password.length <= 128 && (await verifyPassword(password, hash));
  const ticket = await googleTicket(request, db, env, 'reauth');
  if (!ticket || ticket.user_id !== userId || ticket.session_id !== sid || ticket.password_snapshot !== hash) {
    return false;
  }
  // Consume atomically via used_nonces while re-checking live session, credential snapshot, and link.
  const consumed = await db
    .prepare(
      `INSERT INTO used_nonces (jti, expires_at)
       SELECT ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
         AND EXISTS (
           SELECT 1 FROM users u JOIN user_sessions s ON s.user_id = u.id
           WHERE u.id = ? AND s.id = ? AND u.password_hash = ? AND u.google_sub = ?
         )
       RETURNING jti`,
    )
    .bind(ticket.jti, ticket.expires_at, ticket.jti, userId, sid, hash, ticket.subject)
    .first();
  if (consumed) {
    await db.prepare('DELETE FROM used_nonces WHERE expires_at <= ?').bind(new Date().toISOString()).run().catch(() => undefined);
  }
  return !!consumed;
}
