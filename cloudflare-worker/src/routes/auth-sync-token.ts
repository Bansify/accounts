/**
 * Mint a short-lived first-party OAuth access token for Browser Sync PIN management.
 * Cookie-authenticated and CSRF-protected; never returns a refresh token or sets cookies.
 */
import type { D1Database, Env, ResponseWrapper } from '../types.ts';
import { apiError, json, parseJsonStringArray } from '../http.ts';
import { issueOAuthAccessToken, sha256Hex } from '../crypto.ts';
import { findOAuthClient } from '../oauth-helpers.ts';
import { firstPartyAllowed } from '../first-party.ts';
import { resolveSession } from '../sessions.ts';
import { oauthQuery } from '../db.ts';

const SYNC_TOKEN_TTL_SECONDS = 300;
const BROWSER_CLIENT_ID = 'browser';
const REQUIRED_SCOPES = ['profile', 'email'];

export async function handleAuthSyncTokenRoute(
  request: Request,
  db: D1Database,
  env: Env,
  route: string,
  withCors: ResponseWrapper,
): Promise<Response | null> {
  if (route !== '/auth/sync-token' || request.method !== 'POST') return null;

  const session = await oauthQuery(() => resolveSession(request, db, env));
  const rotated = session.newCookies || [];
  if (!session.ok || !session.authUser?.sessionId) {
    return withCors(apiError('Please sign in first', 401), rotated);
  }

  const client = await findOAuthClient(db, BROWSER_CLIENT_ID);
  if (!firstPartyAllowed(client)) {
    return withCors(
      json(
        {
          error: 'browser_client_unavailable',
          message: 'Browser Sync is not enabled on this server yet.',
        },
        503,
      ),
      rotated,
    );
  }

  const allowedScopes = parseJsonStringArray(client.allowed_scopes);
  const scopes = REQUIRED_SCOPES.filter((s) => allowedScopes.includes(s));
  if (scopes.length === 0) {
    return withCors(
      json({ error: 'browser_client_unavailable', message: 'Browser Sync scopes are not configured.' }, 503),
      rotated,
    );
  }

  const uid = session.authUser.id;
  const sid = session.authUser.sessionId;
  const userRow = await db
    .prepare('SELECT username, password_hash FROM users WHERE id = ? LIMIT 1')
    .bind(uid)
    .first();
  if (!userRow?.username || !userRow?.password_hash) {
    return withCors(apiError('Please sign in first', 401), rotated);
  }

  const accessToken = await issueOAuthAccessToken(env, {
    userId: uid,
    username: String(userRow.username),
    clientId: String(client.id),
    scopes,
    ttlSeconds: SYNC_TOKEN_TTL_SECONDS,
  });
  const accessHash = await sha256Hex(accessToken);
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + SYNC_TOKEN_TTL_SECONDS * 1000).toISOString();
  const scopeJson = JSON.stringify(scopes);

  const liveCheck = `EXISTS (
    SELECT 1 FROM users u
    JOIN user_sessions s ON s.user_id = u.id
    JOIN ecosystem_apps c ON c.id = ? AND c.first_party = 1 AND c.active = 1 AND c.allowed_scopes = ?
    WHERE u.id = ? AND u.password_hash = ? AND s.id = ?
  )`;

  // Union requested scopes into any existing browser grant so Android's offline_access is preserved.
  const results = await oauthQuery(() =>
    db.batch([
      db
        .prepare(
          `INSERT INTO app_authorizations (id, user_id, app_id, scopes, granted_at, last_used_at)
           SELECT ?, ?, ?, ?, ?, ? WHERE (${liveCheck})
           ON CONFLICT (user_id, app_id) DO UPDATE SET
             last_used_at = excluded.last_used_at,
             scopes = (
               SELECT json_group_array(value) FROM (
                 SELECT value FROM json_each(app_authorizations.scopes)
                 UNION SELECT value FROM json_each(excluded.scopes)
               )
             )`,
        )
        .bind(
          crypto.randomUUID(),
          uid,
          client.id,
          scopeJson,
          nowIso,
          nowIso,
          client.id,
          client.allowed_scopes,
          uid,
          userRow.password_hash,
          sid,
        ),
      db
        .prepare(
          `INSERT INTO oauth_credential_bindings
             (credential_hash, kind, user_id, client_id, grant_id, password_snapshot, expires_at, bot_verified, source_session_id)
           SELECT ?, 'access', a.user_id, a.app_id, a.id, ?, ?, ?, ?
             FROM app_authorizations a
            WHERE a.user_id = ? AND a.app_id = ? AND (${liveCheck})
           RETURNING credential_hash`,
        )
        .bind(
          accessHash,
          userRow.password_hash,
          expiresIso,
          env.TURNSTILE_REQUIRED === 'true' ? 1 : 0,
          sid,
          uid,
          client.id,
          client.id,
          client.allowed_scopes,
          uid,
          userRow.password_hash,
          sid,
        ),
      db
        .prepare(
          `DELETE FROM oauth_credential_bindings WHERE credential_hash IN (
             SELECT credential_hash FROM oauth_credential_bindings WHERE expires_at <= ? LIMIT 200
           )`,
        )
        .bind(nowIso),
    ]),
  );

  if (!results[1].results?.length) {
    return withCors(apiError('Session changed; please sign in again', 401), rotated);
  }

  return withCors(
    json(
      {
        ok: true,
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: SYNC_TOKEN_TTL_SECONDS,
        client_id: String(client.id),
        account_id: uid,
      },
      200,
    ),
    rotated,
  );
}
