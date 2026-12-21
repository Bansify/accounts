/** Upstream Google redirects with stateless HMAC-signed flow cookies + atomic nonce guard. */
import { MAX_ACCOUNTS_PER_GOOGLE, type D1Database, type Env, type ResponseWrapper } from '../types.ts';
import { b64url, getSigningSecret, randomToken, sha256Hex, timingSafeEqual, verifyJwt } from '../crypto.ts';
import { inspectBrowserAccounts } from '../browser-slots.ts';
import { manageGoogleMethods } from '../google-method-management.ts';
import { notifyGoogleChange } from '../google-methods.ts';
import { getCookie, resolveSafeRedirectTarget } from '../cookies.ts';
import { json, readJson } from '../http.ts';
import { resolveSession } from '../sessions.ts';
import { exchangeGoogleCode, googleConfig } from '../google-oidc.ts';
import { confirmAccountCredential, googleCookie, googleCookieName, googleTicket, legacyGoogleCookieName, signGoogleProof } from '../google-proofs.ts';
import { authQuery } from '../db.ts';
import { handleGoogleFinish } from '../google-signin.ts';

export async function handleGoogleRoute(
  request: Request,
  db: D1Database,
  env: Env,
  route: string,
  wrap: ResponseWrapper,
): Promise<Response | null> {
  if (!route.startsWith('/auth/google/')) return null;
  return authQuery(() => handleGoogleRequest(request, db, env, route, wrap));
}

async function handleGoogleRequest(
  request: Request,
  db: D1Database,
  env: Env,
  route: string,
  wrap: ResponseWrapper,
): Promise<Response> {
  const managed = await manageGoogleMethods(request, db, env, route, wrap);
  if (managed) return managed;
  const config = googleConfig(env);
  if (route === '/auth/google/config' && request.method === 'GET') return wrap(json({ enabled: !!config }));
  if (!config) return wrap(json({ error: 'google_unavailable', message: 'Google sign-in is not configured yet.' }, 503));
  const url = new URL(request.url);

  if (route === '/auth/google/start' && request.method === 'POST') {
    const body = await readJson(request);
    const purpose = String(body.purpose || 'auth');
    if (!['auth', 'reauth', 'link'].includes(purpose)) return wrap(json({ error: 'invalid_request' }, 400));

    let userId: string | null = null;
    let sid: string | null = null;
    let snapshot: string | null = null;
    let googleSubSnap = '';
    let authuser = 0;
    let cookies: string[] = [];

    if (purpose !== 'auth') {
      const session = await resolveSession(request, db, env);
      if (!session.ok || !session.authUser?.sessionId) return wrap(json({ error: 'unauthorized' }, 401));
      cookies = session.newCookies || [];
      userId = session.authUser.id;
      sid = session.authUser.sessionId;
      if (body.expected_user_id && body.expected_user_id !== userId) return wrap(json({ error: 'account_changed' }, 409), cookies);
      authuser = Math.max(0, (await inspectBrowserAccounts(request, db, env)).validSlots.findIndex((s) => s.userId === userId));
      const account = await db.prepare('SELECT password_hash, google_sub FROM users WHERE id = ?').bind(userId).first();
      if (!account) return wrap(json({ error: 'unauthorized' }, 401), cookies);
      snapshot = String(account.password_hash);
      googleSubSnap = account.google_sub ? String(account.google_sub) : '';
      if (purpose === 'reauth' && !googleSubSnap) return wrap(json({ error: 'google_not_linked' }, 409), cookies);
      if (purpose === 'link') {
        const password = String(body.current_password || '');
        if (googleSubSnap) return wrap(json({ error: 'google_method_limit', message: 'Only one Google account can be connected.' }, 409), cookies);
        if (!(await confirmAccountCredential(request, db, env, userId, sid, password, snapshot))) {
          return wrap(json({ error: 'reauthentication_required', message: 'Confirm your current password before linking Google.' }, 400), cookies);
        }
      }
    }

    const state = randomToken();
    const verifier = randomToken();
    const nonce = randomToken();
    const flowJti = randomToken().slice(0, 32);
    const next = body.next ? resolveSafeRedirectTarget(String(body.next), request, env) : '';
    const flowToken = await signGoogleProof(env, {
      typ: 'google_flow',
      jti: flowJti,
      st: await sha256Hex(state),
      verifier,
      nonce,
      purpose,
      uid: userId,
      sid,
      pw: snapshot,
      gs: googleSubSnap,
      authuser,
      add_mode: body.add === true || body.add_mode === true || url.searchParams.get('add') === '1',
      remember_me: body.remember !== false,
      next_url: next,
    }, 300);

    const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    target.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();

    return wrap(
      json({ ok: true, url: target.toString() }),
      [...cookies, googleCookie(env, 'flow', flowToken, 300), googleCookie(env, 'result', 'pending', 300)],
    );
  }

  if (route === '/auth/google/callback' && request.method === 'GET') {
    const googlePage = `${config.origin}/signin/google/?ui=accounts-v2`;
    const failed = () =>
      wrap(
        new Response(null, { status: 303, headers: { Location: `${googlePage}&error=1`, 'Referrer-Policy': 'no-referrer' } }),
        [googleCookie(env, 'flow', '', 0), googleCookie(env, 'result', 'failed', 300)],
      );

    const state = url.searchParams.get('state') || '';
    const flowToken = getCookie(request, googleCookieName('flow')) || getCookie(request, legacyGoogleCookieName('flow')) || '';
    if (!/^[a-f0-9]{64}$/.test(state) || !flowToken || url.searchParams.getAll('state').length !== 1) return failed();

    const flow = await verifyJwt(flowToken, getSigningSecret(env));
    if (!flow || flow.typ !== 'google_flow' || !flow.jti || !flow.st || !flow.verifier || !flow.nonce) return failed();
    if (!(await timingSafeEqual(await sha256Hex(state), String(flow.st)))) return failed();
    if (url.searchParams.has('error') || url.searchParams.getAll('code').length !== 1) return failed();

    const flowJti = String(flow.jti);
    const flowExpIso = new Date(Number(flow.exp || 0) * 1000).toISOString();
    const purpose = String(flow.purpose || 'auth');
    const now = new Date().toISOString();

    const consumed = purpose === 'auth'
      ? await db
          .prepare('INSERT INTO used_nonces (jti, expires_at) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?) RETURNING jti')
          .bind(flowJti, flowExpIso, flowJti)
          .first()
      : await db
          .prepare(
            `INSERT INTO used_nonces (jti, expires_at)
             SELECT ?, ?
             WHERE NOT EXISTS (SELECT 1 FROM used_nonces WHERE jti = ?)
               AND EXISTS (
                 SELECT 1 FROM users u JOIN user_sessions s ON s.user_id = u.id
                 WHERE u.id = ? AND s.id = ? AND u.password_hash = ? AND coalesce(u.google_sub, '') = ?
               )
             RETURNING jti`,
          )
          .bind(flowJti, flowExpIso, flowJti, String(flow.uid || ''), String(flow.sid || ''), String(flow.pw || ''), String(flow.gs || ''))
          .first();
    if (!consumed) return failed();
    await db.prepare('DELETE FROM used_nonces WHERE expires_at <= ?').bind(now).run().catch(() => undefined);

    let identity;
    try {
      identity = await exchangeGoogleCode(env, url.searchParams.get('code') || '', String(flow.verifier), String(flow.nonce));
    } catch {
      return failed(); // Never log provider tokens or authorization codes.
    }

    // Keep cached display email fresh if already linked, without writing when unchanged.
    await db
      .prepare("UPDATE users SET google_email = ? WHERE google_sub = ? AND coalesce(google_email, '') <> ?")
      .bind(identity.email, identity.subject, identity.email)
      .run();

    if (purpose === 'link') {
      const uid = String(flow.uid || '');
      const sid = String(flow.sid || '');
      const pw = String(flow.pw || '');
      const authuser = Number(flow.authuser || 0);
      const countRow = await db
        .prepare('SELECT COUNT(*) AS cnt FROM users WHERE google_sub = ?')
        .bind(identity.subject)
        .first<{ cnt: number }>();
      if (Number(countRow?.cnt || 0) >= MAX_ACCOUNTS_PER_GOOGLE) {
        return wrap(
          new Response(null, {
            status: 303,
            headers: { Location: `${config.origin}/u/${authuser}/me?google=limit#security` },
          }),
          [googleCookie(env, 'flow', '', 0)],
        );
      }
      const linked = await db
        .prepare(
          `UPDATE users SET google_sub = ?, google_email = ?, updated_at = ?
           WHERE id = ? AND password_hash = ? AND google_sub IS NULL
             AND EXISTS (SELECT 1 FROM user_sessions WHERE id = ? AND user_id = ?)
             AND (SELECT COUNT(*) FROM users WHERE google_sub = ?) < ?
           RETURNING id`,
        )
        .bind(identity.subject, identity.email, now, uid, pw, sid, uid, identity.subject, MAX_ACCOUNTS_PER_GOOGLE)
        .first()
        .catch(() => null);
      if (!linked) return failed();
      const sent = await notifyGoogleChange(db, env, uid, 'added', identity.email, [], request);
      return wrap(
        new Response(null, {
          status: 303,
          headers: { Location: `${config.origin}/u/${authuser}/me?google=linked${sent ? '' : '&notification=failed'}#security` },
        }),
        [googleCookie(env, 'flow', '', 0)],
      );
    }

    if (purpose === 'reauth') {
      const uid = String(flow.uid || '');
      const matched = await db.prepare('SELECT id FROM users WHERE id = ? AND google_sub = ?').bind(uid, identity.subject).first();
      if (!matched) return failed();
      const reauthCookie = await signGoogleProof(env, {
        typ: 'google_reauth',
        jti: randomToken().slice(0, 32),
        sub: identity.subject,
        email: identity.email,
        authoritative: identity.authoritative,
        first_name: identity.firstName,
        last_name: identity.lastName,
        uid,
        sid: String(flow.sid || ''),
        pw: String(flow.pw || ''),
      }, 300);
      return wrap(
        new Response(null, { status: 303, headers: { Location: `${googlePage}&reauth=1`, 'Referrer-Policy': 'no-referrer' } }),
        [googleCookie(env, 'flow', '', 0), googleCookie(env, 'reauth', reauthCookie, 300)],
      );
    }

    const pendingCookie = await signGoogleProof(env, {
      typ: 'google_pending',
      jti: randomToken().slice(0, 32),
      sub: identity.subject,
      email: identity.email,
      authoritative: identity.authoritative,
      first_name: identity.firstName,
      last_name: identity.lastName,
      add_mode: Boolean(flow.add_mode),
      remember_me: flow.remember_me !== false,
      next_url: String(flow.next_url || ''),
    }, 300);
    return wrap(
      new Response(null, { status: 303, headers: { Location: googlePage, 'Referrer-Policy': 'no-referrer' } }),
      [googleCookie(env, 'flow', '', 0), googleCookie(env, 'pending', pendingCookie, 300)],
    );
  }

  if (route === '/auth/google/status' && request.method === 'GET' && url.searchParams.get('reauth') === '1') {
    const session = await resolveSession(request, db, env);
    if (!session.ok || !session.authUser?.sessionId) return wrap(json({ error: 'unauthorized' }, 401));
    const ticket = await googleTicket(request, db, env, 'reauth');
    const ready = !!(ticket && ticket.user_id === session.authUser.id && ticket.session_id === session.authUser.sessionId);
    const resultCookie = getCookie(request, googleCookieName('result')) ?? getCookie(request, legacyGoogleCookieName('result'));
    return wrap(json({ ok: true, ready, failed: resultCookie === 'failed' }), session.newCookies || []);
  }

  return handleGoogleFinish(request, db, env, route, wrap);
}
