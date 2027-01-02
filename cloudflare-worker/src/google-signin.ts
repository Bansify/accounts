/** One-use Google onboarding and account selection backed directly by users.google_sub. */
import type { D1Database, Env, ResponseWrapper } from './types.ts';
import { ACCOUNT_SLOTS, MAX_ACCOUNTS_PER_GOOGLE } from './types.ts';
import { GENDER_VALUES, isValidNewUsername, json, readJson, RESERVED_USERNAMES } from './http.ts';
import { googleTicket, NO_PASSWORD_PREFIX } from './google-proofs.ts';
import { completeSignIn } from './signin-session.ts';
import { inspectBrowserAccounts } from './browser-slots.ts';
import { logActivity } from './users.ts';

export async function handleGoogleFinish(
  request: Request,
  db: D1Database,
  env: Env,
  route: string,
  wrap: ResponseWrapper,
): Promise<Response> {
  if (!((route === '/auth/google/status' && request.method === 'GET') || (route === '/auth/google/finish' && request.method === 'POST'))) {
    return wrap(json({ error: 'not_found' }, 404));
  }
  const ticket = await googleTicket(request, db, env, 'auth');
  const expired = () => wrap(json({ error: 'verification_expired', message: 'Google verification expired. Please continue with Google again.' }, 401));
  if (!ticket) return expired();

  if (request.method === 'GET') {
    const linked = await db
      .prepare(
        `SELECT u.id, u.username, p.first_name, p.last_name, p.avatar_url
           FROM users u JOIN profiles p ON p.id = u.id
          WHERE u.google_sub = ? ORDER BY u.created_at, u.id`,
      )
      .bind(ticket.subject)
      .all<{ id: string; username: string; first_name?: string | null; last_name?: string | null; avatar_url?: string | null }>();
    const activeSlots = await inspectBrowserAccounts(request, db, env);
    const activeByUserId = new Map<string, number>();
    activeSlots.validSlots.forEach((slot, idx) => {
      if (!activeByUserId.has(slot.userId)) {
        activeByUserId.set(slot.userId, idx);
      }
    });
    const accounts = (linked.results || []).map((row) => {
      const slotAuthuser = activeByUserId.get(String(row.id));
      return {
        ...row,
        signed_in: slotAuthuser !== undefined,
        authuser: slotAuthuser ?? null,
      };
    });
    const res = json({
      ok: true,
      new_user: accounts.length === 0,
      accounts,
      max_accounts: MAX_ACCOUNTS_PER_GOOGLE,
      can_create_account: accounts.length < MAX_ACCOUNTS_PER_GOOGLE,
      first_name: ticket.first_name,
      last_name: ticket.last_name,
      google_email: ticket.provider_email,
      add_mode: ticket.add_mode,
      next_url: ticket.next_url,
    });
    for (const cookie of activeSlots.cookiesToSet) {
      res.headers.append('Set-Cookie', cookie);
    }
    return wrap(res);
  }

  const body = await readJson(request);
  // Explicit choice is mandatory. Never silently pick the first linked account.
  const action = body.action;
  if (!['select', 'create'].includes(action)) {
    return wrap(json({ error: 'selection_required', message: 'Choose a Bansify Account or add a new account.' }, 400));
  }

  let account =
    action === 'select'
      ? await db
          .prepare('SELECT id, username, password_hash FROM users WHERE id = ? AND google_sub = ?')
          .bind(String(body.account_id || ''), ticket.subject)
          .first()
      : null;
  if (action === 'select' && !account) {
    return wrap(json({ error: 'invalid_account', message: 'This account is not available for this Google verification.' }, 400));
  }

  const slots = await inspectBrowserAccounts(request, db, env);
  if (slots.validSlots.length >= ACCOUNT_SLOTS.length && !slots.validSlots.some((s) => s.userId === account?.id)) {
    return wrap(json({
      error: 'max_accounts_reached',
      message: `Maximum ${ACCOUNT_SLOTS.length} accounts can stay signed in on one browser. Sign out of one first.`,
    }, 409));
  }

  const now = new Date().toISOString();
  if (!account) {
    const linkedCountRow = await db
      .prepare('SELECT COUNT(*) AS cnt FROM users WHERE google_sub = ?')
      .bind(ticket.subject)
      .first<{ cnt: number }>();
    if (Number(linkedCountRow?.cnt || 0) >= MAX_ACCOUNTS_PER_GOOGLE) {
      return wrap(json({
        error: 'google_account_limit',
        message: `You can create or link up to ${MAX_ACCOUNTS_PER_GOOGLE} Bansify Accounts per Google account.`,
      }, 409));
    }

    const username = String(body.username || '').trim().toLowerCase();
    const first = String(body.first_name || '').trim();
    const last = String(body.last_name || '').trim();
    const dob = String(body.date_of_birth || '').trim();
    const gender = String(body.gender || '').trim();
    if (username.length < 3 || !isValidNewUsername(username) || RESERVED_USERNAMES.has(username)) {
      return wrap(json({ error: 'invalid_username', message: 'Choose an available username with 3-24 letters and numbers only.' }, 400));
    }
    if (!first || !last || first.length > 100 || last.length > 100) {
      return wrap(json({ error: 'invalid_name', message: 'Enter your first and last name (up to 100 characters each).' }, 400));
    }
    if (body.confirm_recovery_email !== true || body.accept_terms !== true) {
      return wrap(json({ error: 'confirmation_required', message: 'Confirm your recovery email and accept the terms.' }, 400));
    }
    if (
      (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !Number.isFinite(Date.parse(dob)) || new Date(dob) >= new Date() || new Date(dob).toISOString().slice(0, 10) !== dob)) ||
      (gender && !GENDER_VALUES.includes(gender))
    ) {
      return wrap(json({ error: 'invalid_profile', message: 'Check your date of birth and gender.' }, 400));
    }

    const id = crypto.randomUUID();
    const disabled = NO_PASSWORD_PREFIX + crypto.randomUUID();
    try {
      const result = await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, username, password_hash, google_sub, google_email, created_passwordless, created_at, updated_at)
             SELECT ?, ?, ?, ?, ?, 1, ?, ?
             WHERE NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
               AND (SELECT COUNT(*) FROM users WHERE google_sub = ?) < ?
             RETURNING id`,
          )
          .bind(id, username, disabled, ticket.subject, ticket.provider_email, now, now, ticket.jti, ticket.subject, MAX_ACCOUNTS_PER_GOOGLE),
        db
          .prepare(
            `INSERT INTO profiles (id, username, first_name, last_name, recovery_email, recovery_email_verified, date_of_birth, gender)
             SELECT ?, ?, ?, ?, ?, ?, ?, ?
             WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)
               AND NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)`,
          )
          .bind(id, username, first, last, ticket.provider_email, ticket.authoritative ? 1 : 0, dob || null, gender || null, id, ticket.jti),
        db
          .prepare(
            `INSERT INTO used_nonces (jti, expires_at)
             SELECT ?, ?
             WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)
               AND NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
             RETURNING jti`,
          )
          .bind(ticket.jti, ticket.expires_at, id, ticket.jti),
      ]);
      if (!result[0].results?.length || !result[2].results?.length) return expired();
    } catch (error) {
      if (!/UNIQUE constraint failed/i.test(String(error))) throw error;
      return wrap(json({ error: 'account_conflict', message: 'This username was just registered. Choose another username or continue with Google again.' }, 409));
    }
    account = { id, username, password_hash: disabled };
    await logActivity(db, id, 'signup', 'Account created with Google', 'No password added', request);
  } else {
    const consumed = await db
      .prepare(
        `INSERT INTO used_nonces (jti, expires_at)
         SELECT ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
           AND EXISTS (SELECT 1 FROM users WHERE id = ? AND google_sub = ?)
         RETURNING jti`,
      )
      .bind(ticket.jti, ticket.expires_at, ticket.jti, account.id, ticket.subject)
      .first();
    if (!consumed) return expired();
  }

  const credentials = { userId: String(account.id), username: String(account.username), passwordHash: String(account.password_hash) };
  const options = {
    remember: !!ticket.remember_me,
    addMode: !!ticket.add_mode || slots.validSlots.length > 0,
  };
  return completeSignIn(request, db, env, credentials, options, wrap, {
    statements: [],
    method: 'google',
    sql: `EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
      AND EXISTS (SELECT 1 FROM users WHERE id = ? AND google_sub = ?)`,
    bindings: [ticket.jti, account.id, ticket.subject],
  });
}
