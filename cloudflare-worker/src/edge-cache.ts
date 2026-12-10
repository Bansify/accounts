/** Short-TTL Cloudflare Edge Cache helper for server-to-server & sibling-origin `GET /auth/me` bursts. */
import { sha256Hex } from './crypto.ts';
import { getCookie } from './cookies.ts';
import { ACTIVE_COOKIE_NAME, ACCOUNTS_COOKIE_NAME, type Env } from './types.ts';

const ME_CACHE_TTL_SECONDS = 10;

function getEdgeCache(): Cache | undefined {
  return typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache })?.default : undefined;
}

async function buildMeCacheRequest(request: Request, url: URL, env?: Env): Promise<Request | null> {
  const cookieHeader = request.headers.get('Cookie') || '';
  if (!cookieHeader) return null;
  if (request.headers.has('Authorization')) return null;

  const origin = (request.headers.get('Origin') || '').replace(/\/+$/, '');
  const hubOrigin = (env?.AUTH_HUB_URL || '').replace(/\/+$/, '');
  // Always serve live D1 inside the Accounts settings hub so edits reflect immediately,
  // while caching bursts from sibling ecosystem apps (`mail.`, `drive.`, `notes.`, `pay.`).
  if (origin && hubOrigin && origin === hubOrigin) return null;

  if (!getCookie(request, ACTIVE_COOKIE_NAME) || !getCookie(request, ACCOUNTS_COOKIE_NAME)) return null;

  const selector =
    url.searchParams.get('authuser') ??
    url.searchParams.get('u') ??
    request.headers.get('X-Gothwad-Authuser') ??
    request.headers.get('X-Bansify-Authuser') ??
    '';

  const keyDigest = await sha256Hex(`${origin}\0${cookieHeader}\0${selector}`);
  return new Request(`https://accounts-edge-cache.internal/v1/auth-me/${keyDigest}`, { method: 'GET' });
}

export async function readEdgeMeCache(request: Request, url: URL, env?: Env): Promise<Response | null> {
  const cache = getEdgeCache();
  if (!cache) return null;
  const cacheReq = await buildMeCacheRequest(request, url, env);
  if (!cacheReq) return null;
  const hit = await cache.match(cacheReq).catch(() => undefined);
  if (!hit) return null;
  const cloned = new Response(hit.body, hit);
  cloned.headers.set('Cache-Control', 'no-store');
  cloned.headers.set('Pragma', 'no-cache');
  return cloned;
}

export async function writeEdgeMeCache(request: Request, url: URL, response: Response, env?: Env): Promise<void> {
  if (response.status !== 200 || response.headers.getSetCookie().length > 0) return;
  const cache = getEdgeCache();
  if (!cache) return;
  const cacheReq = await buildMeCacheRequest(request, url, env);
  if (!cacheReq) return;
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', `public, max-age=${ME_CACHE_TTL_SECONDS}`);
  headers.delete('Pragma');
  headers.delete('Set-Cookie');
  await cache.put(cacheReq, new Response(response.clone().body, { status: 200, headers })).catch(() => undefined);
}
