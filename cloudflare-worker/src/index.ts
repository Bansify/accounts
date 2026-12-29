/**
 * =============================================================================
 * BANSIFY ACCOUNTS - 100% CLOUDFLARE NATIVE AUTH & OAUTH 2.0 WORKER ENTRYPOINT
 * =============================================================================
 * Modular Worker router (< 120 lines) dispatching cleanly across cohesive
 * domain modules while preserving 100% public re-export compatibility:
 *   - `types.ts`                  - D1, R2, Env & Multi-Account (`u/0..4`) models
 *   - `db.ts`                     - Cold-start WeakMap D1 bootstrap & error isolation
 *   - `http.ts`                   - JSON/Form parsers, validators & CORS
 *   - `crypto.ts`                 - PBKDF2-SHA256, SHA-256 tokens & HS256 JWTs
 *   - `cookies.ts`                - Subdomain SSO cookies (`a`..`e`) & CSRF checks
 *   - `users.ts`                  - Account lookup, profile formatting & Resend mail
 *   - `sessions.ts`               - Atomic rotation, `authuser` & multi-tab resilience
 *   - `browser-slots.ts`          - Browser slot inspection, ordering & sign-in cookies
 *   - `oauth-helpers.ts`          - S256 PKCE & OAuth consent UI renderer
 *   - `routes/public-internal.ts` - `/internal/usernames/*`, `/avatars/*`, `/health`
 *   - `routes/auth-entry.ts`      - `/auth/check-*`, `/auth/signup`
 *   - `routes/auth-session.ts`    - `/auth/signin`, `/auth/signout`, `/auth/refresh`
 *   - `routes/auth-switch.ts`     - `/auth/accounts`, `/auth/switch` (`GET`/`POST`), slot signout
 *   - `routes/auth-accounts.ts`   - `/auth/me`, `/auth/forgot-password`, `/auth/reset-password`
 *   - `routes/auth-profile.ts`    - `/auth/update-profile`, `/auth/sessions`, `/auth/avatar`, `/auth/export`, `/auth/delete-account`
 *   - `routes/oauth.ts`           - `/oauth/*` OAuth 2.0 + S256 PKCE provider endpoints
 * =============================================================================
 */

import { getNativeDb, NativeMigrationRequiredError } from './native-db.ts';
import { trustedApps, assetLinks } from './routes/trusted-apps.ts';
import { verifyBot } from './turnstile.ts';
import type { Env } from './types.ts';
import { isUnsafeBrowserMutation } from './origins.ts';
import { enforceAuthRateLimit } from './auth-rate-limit.ts';
import { DatabaseUnavailableError, getDb, OAuthDatabaseError } from './db.ts';
import { apiError, buildCorsHeaders, json, readJson } from './http.ts';
import { handleInternalRoute, handlePublicRoute } from './routes/public-internal.ts';
import { handleAuthEntryRoute } from './routes/auth-entry.ts';
import { handleAuthSessionRoute } from './routes/auth-session.ts';
import { handleAuthSwitchRoute } from './routes/auth-switch.ts';
import { handleAuthAccountsRoute } from './routes/auth-accounts.ts';
import { handleAuthProfileRoute } from './routes/auth-profile.ts';
import { handleAuthSyncTokenRoute } from './routes/auth-sync-token.ts';
import { handleSyncKeyRoute } from './routes/sync-key.ts';
import { handleRecoveryChangeRoute } from './routes/auth-recovery-change.ts';
import { handleGoogleRoute } from './routes/auth-google.ts';
import { handleOAuthRoute } from './routes/oauth.ts';

export type {
  D1Meta,
  D1Result,
  D1PreparedStatement,
  D1Database,
  R2ObjectBody,
  R2Bucket,
  Env,
  AccountSlot,
  AccountCookieEntry,
  PublicAccountSummary,
} from './types.ts';
export { ACCOUNT_SLOTS, ACCOUNTS_COOKIE_NAME, ACTIVE_COOKIE_NAME } from './types.ts';
export { buildCorsHeaders } from './http.ts';
export { hashPassword, verifyPassword, issueSessionAccessToken } from './crypto.ts';
export {
  cookieDomain,
  isAccountSlot,
  slotCookieName,
  signAccountsCookieValue,
  verifyAccountsCookieValue,
  isTrustedBansifyOrigin,
  isTrustedGothwadOrigin,
  verifyCsrfOrigin,
  resolveSafeRedirectTarget,
} from './cookies.ts';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const route = pathname.startsWith('/api') ? pathname.slice(4) : pathname;

    // 1. Server-to-Server Internal Lookup (no CORS, no cookies, Cache-Control: no-store)
    const internalRes = await handleInternalRoute(request, env, route);
    if (internalRes) return internalRes;

    const corsHeaders = buildCorsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    let oauthCookies: string[] = [];
    const withCors = (res: Response, newCookies: string[] = oauthCookies): Response => {
      corsHeaders.forEach((v, k) => res.headers.set(k, v));
      res.headers.set('X-Content-Type-Options', 'nosniff');
      res.headers.set('X-Frame-Options', 'DENY');
      if (!res.headers.has('Referrer-Policy')) res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      if (!res.headers.has('Content-Security-Policy')) {
        res.headers.set('Content-Security-Policy', "object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
      }
      for (const cookie of newCookies) res.headers.append('Set-Cookie', cookie);
      if (route.startsWith('/auth/') || route.startsWith('/oauth/') || route.startsWith('/mobile/') || route.startsWith('/sync/')) {
        res.headers.set('Cache-Control', 'no-store');
        res.headers.set('Pragma', 'no-cache');
      }
      return res;
    };

    try {
      if ((route.startsWith('/auth/') || route.startsWith('/oauth/') || route.startsWith('/sync/')) && isUnsafeBrowserMutation(request, env)) {
        return withCors(json({ error: 'csrf_rejected', message: 'Untrusted request origin' }, 403));
      }
      // 2. Public Avatars & Health Check
      const publicRes = await handlePublicRoute(request, url, env, route, withCors);
      if (publicRes) return publicRes;

      const native = route.startsWith('/oauth/') ||
        route === '/auth/sync-token' ||
        route === '/sync/key' || route.startsWith('/sync/key/') ||
        route === '/apps/trusted' || route === '/.well-known/assetlinks.json';
      const db = native ? await getNativeDb(env) : await getDb(env);

      const limited = await enforceAuthRateLimit(request, db, env, route);
      if (limited) return withCors(limited);

      if (route === '/.well-known/assetlinks.json' && request.method === 'GET') return withCors(await assetLinks(db));
      if (route === '/apps/trusted' && request.method === 'GET') return withCors(await trustedApps(db, env));
      if (route === '/auth/bot-config' && request.method === 'GET') return withCors(json({
        required: env.TURNSTILE_REQUIRED === 'true', site_key: env.TURNSTILE_SITE_KEY || '',
      }));
      if (request.method === 'POST' && ['/auth/signin', '/auth/signup'].includes(route)) {
        const body = await readJson(request.clone());
        const botError = await verifyBot(request, env, body.turnstile_token, route.slice(6));
        if (botError) return withCors(botError);
      }
      // 3. Auth Entry, Session, Multi-Account Switcher, Profile & OAuth 2.0 Routes
      return (
        (await handleGoogleRoute(request, db, env, route, withCors)) ??
        (await handleAuthEntryRoute(request, url, db, env, route, withCors)) ??
        (await handleAuthSessionRoute(request, url, db, env, route, withCors)) ??
        (await handleAuthSwitchRoute(request, url, db, env, route, withCors)) ??
        (await handleAuthAccountsRoute(request, db, env, route, withCors)) ??
        (await handleRecoveryChangeRoute(request, db, env, route, withCors)) ??
        (await handleAuthProfileRoute(request, db, env, route, withCors)) ??
        (await handleAuthSyncTokenRoute(request, db, env, route, withCors)) ??
        (await handleSyncKeyRoute(request, url, db, env, route, withCors)) ??
        (await handleOAuthRoute(request, url, db, env, route, withCors, (c) => {
          oauthCookies = c;
        })) ??
        withCors(apiError('Endpoint not found', 404))
      );
    } catch (err: any) {
      if (err instanceof NativeMigrationRequiredError) {
        return withCors(json({ error: 'migration_required',
          message: 'OAuth and mobile features require database migration 14. Browser sign-in remains available.' },
          503, { 'Cache-Control': 'no-store' }));
      }
      if (err instanceof OAuthDatabaseError) {
        return withCors(
          json(
            {
              error: 'temporarily_unavailable',
              error_description: 'OAuth storage is unavailable. Please try again later.',
            },
            503,
          ),
        );
      }
      if (err instanceof DatabaseUnavailableError) {
        return withCors(json({ error: 'service_unavailable', message: err.message }, 503));
      }
      console.error('Worker error:', err);
      return withCors(apiError('Internal server error', 500));
    }
  },
};
