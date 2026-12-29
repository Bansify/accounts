import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createLocalD1 } from './tools/local-d1.mjs';
import { arenaPreviewOrigin } from './tools/preview-origin.mjs';
import { previewSetCookie } from './tools/preview-cookies.mjs';
import { previewAuthTrace } from './tools/preview-auth-trace.mjs';
import { getDb } from './cloudflare-worker/src/db.ts';
import { hashPassword } from './cloudflare-worker/src/crypto.ts';
import workerModule from './cloudflare-worker/src/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const PUBLIC_PREVIEW_ORIGIN = arenaPreviewOrigin(process.env);
const DIST_ROOT = path.join(__dirname, 'dist');
const PUBLIC_ROOT = path.join(__dirname, 'public');
const DB_FILE = process.env.LOCAL_D1_PATH || path.join(__dirname, '.local-d1.sqlite');

const APP_URL_ORIGIN = (() => {
  if (PUBLIC_PREVIEW_ORIGIN || !process.env.APP_URL) return null;
  if (process.env.CI || process.env.CF_PAGES || process.env.WORKERS_CI) return null;
  try {
    return new URL(process.env.APP_URL).origin;
  } catch {
    return null;
  }
})();

// Real persistent SQLite engine matching Cloudflare D1 (`env.DB`) 100%.
const localDb = createLocalD1(DB_FILE);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function isWorkerRoute(pathname) {
  if (pathname.startsWith('/api/') || pathname.startsWith('/avatars/')) return true;
  if (pathname === '/.well-known/assetlinks.json') return true;
  if (pathname.startsWith('/oauth/') && !pathname.startsWith('/oauth/callback')) return true;
  return false;
}

function adaptSetCookieForFrame(cookie, env, appOrigin) {
  const afterPreview = previewSetCookie(cookie, env);
  if (!appOrigin || !/^(?:bansify|gothwad)_[a-z_]+=/.test(afterPreview)) return afterPreview;
  if (!/;\s*Secure(?:;|$)/i.test(afterPreview) || /;\s*Partitioned(?:;|$)/i.test(afterPreview)) {
    return afterPreview;
  }
  return afterPreview.replace(/;\s*SameSite=Lax(?=;|$)/i, '; SameSite=None') + '; Partitioned';
}

function readCspHeader() {
  const headersPath = fs.existsSync(path.join(DIST_ROOT, '_headers'))
    ? path.join(DIST_ROOT, '_headers')
    : path.join(PUBLIC_ROOT, '_headers');
  if (!fs.existsSync(headersPath)) return null;
  const match = fs.readFileSync(headersPath, 'utf8').match(/^  Content-Security-Policy: (.+)$/m);
  if (!match) return null;
  return match[1].replace("frame-ancestors 'none'", 'frame-ancestors *');
}

async function handleWorkerRequest(req, res, url) {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

    const proto = req.headers['x-forwarded-proto'] || 'http';
    const hostOrigin = `${proto}://${req.headers.host || `localhost:${PORT}`}`;
    const origin =
      PUBLIC_PREVIEW_ORIGIN ||
      (APP_URL_ORIGIN && (!req.headers.origin || req.headers.origin === APP_URL_ORIGIN)
        ? APP_URL_ORIGIN
        : hostOrigin);
    const allowedOrigins = process.env.ALLOWED_ORIGINS || [origin, APP_URL_ORIGIN].filter(Boolean).join(',');

    const webReq = new Request(`${origin}${url.pathname}${url.search}`, {
      method: req.method,
      headers: req.headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? body : undefined,
      duplex: 'half',
    });

    const env = {
      DB: localDb,
      APP_DOMAIN: process.env.APP_DOMAIN || 'bansify.com',
      AUTH_HUB_URL: process.env.AUTH_HUB_URL || APP_URL_ORIGIN || origin,
      API_DOMAIN: process.env.API_DOMAIN || '',
      DEV_MODE: process.env.DEV_MODE || 'true',
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      JWT_SECRET: process.env.JWT_SECRET || 'dev-only-jwt-secret-key',
      MAIL_INTERNAL_TOKEN: process.env.MAIL_INTERNAL_TOKEN || 'dev-mail-internal-token',
      MFA_ENCRYPTION_KEY: process.env.MFA_ENCRYPTION_KEY,
      WEBAUTHN_RP_ID: process.env.WEBAUTHN_RP_ID,
      SSO_PROXY_TOKEN: process.env.SSO_PROXY_TOKEN,
      SYNC_PIN_PEPPER: process.env.SYNC_PIN_PEPPER,
      ALLOWED_ORIGINS: allowedOrigins,
    };

    const webRes = await workerModule.fetch(webReq, env);
    res.statusCode = webRes.status;
    webRes.headers.forEach((v, k) => {
      if (k.toLowerCase() !== 'set-cookie') res.setHeader(k, v);
    });
    const cookies = (webRes.headers.getSetCookie?.() || []).map((c) =>
      adaptSetCookieForFrame(c, process.env, APP_URL_ORIGIN),
    );
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    const trace = previewAuthTrace(req, url.pathname, webRes.status, cookies, process.env);
    if (trace) console.log('[preview-auth]', JSON.stringify(trace));
    const resBuf = await webRes.arrayBuffer();
    res.end(Buffer.from(resBuf));
  } catch (err) {
    console.error('API Error:', err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Internal server error' }));
  }
}

function serveProductionStatic(req, res, url) {
  const cleanRel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const candidate = path.join(DIST_ROOT, cleanRel);
  let filePath = null;
  if (path.resolve(candidate).startsWith(DIST_ROOT) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    filePath = candidate;
  } else if (!path.extname(url.pathname)) {
    const spaFallback = path.join(DIST_ROOT, 'index.html');
    if (fs.existsSync(spaFallback)) filePath = spaFallback;
  }

  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1 style="font-family:sans-serif;color:#e6edf3;background:#0d1117;padding:40px;margin:0;height:100vh;">404 - Not found<br><br><a href="/signin" style="color:#2f80ed;font-size:16px;">Go to Bansify Sign In</a></h1>');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const isAsset = /^\/assets\/.+/.test(url.pathname);
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  const csp = readCspHeader();
  if (csp) headers['Content-Security-Policy'] = csp;
  if (url.pathname.startsWith('/widget/')) {
    headers['Access-Control-Allow-Origin'] = '*';
    headers['Cross-Origin-Resource-Policy'] = 'cross-origin';
  }
  const trace = previewAuthTrace(req, url.pathname, 200, [], process.env);
  if (trace) console.log('[preview-auth]', JSON.stringify(trace));
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

async function ensureDevTestAccount() {
  const devTestEnabled =
    !IS_PROD &&
    !process.env.LOCAL_D1_PATH &&
    process.env.DEV_MODE !== 'false' &&
    !process.env.CI &&
    !process.env.CF_PAGES &&
    !process.env.WORKERS_CI;
  if (!devTestEnabled) return;

  await getDb({
    DB: localDb,
    APP_DOMAIN: process.env.APP_DOMAIN || 'bansify.com',
    DEV_MODE: 'true',
  });
  await localDb.exec(fs.readFileSync(path.join(__dirname, 'migrations/0020_sync_key_vault.sql'), 'utf8'));
  const existing = await localDb
    .prepare('SELECT id FROM users WHERE username = ? LIMIT 1')
    .bind('test')
    .first();
  if (existing) return;

  const userId = 'dev-test-user-0001';
  const nowIso = new Date().toISOString();
  const passwordHash = await hashPassword('test');
  await localDb.batch([
    localDb
      .prepare(
        `INSERT OR IGNORE INTO users (id, username, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(userId, 'test', passwordHash, nowIso, nowIso),
    localDb
      .prepare(
        `INSERT OR IGNORE INTO profiles (
           id, username, first_name, last_name, recovery_email, recovery_email_verified,
           date_of_birth, gender, storage_used_bytes, storage_limit_bytes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        userId,
        'test',
        'Test',
        'User',
        'test@example.com',
        1,
        '2000-01-15',
        'Other',
        268435456,
        5368709120,
        nowIso,
        nowIso,
      ),
    localDb
      .prepare(
        `INSERT OR IGNORE INTO account_activity (id, user_id, type, title, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind('dev-act-1', userId, 'signin', 'Signed in', 'Development preview session', nowIso),
    localDb
      .prepare(
        `INSERT OR IGNORE INTO account_activity (id, user_id, type, title, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind('dev-act-2', userId, 'profile_update', 'Profile updated', 'Initial development profile', nowIso),
    localDb
      .prepare(
        `INSERT OR IGNORE INTO app_authorizations (id, user_id, app_id, scopes, granted_at, last_used_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind('dev-auth-1', userId, 'gothwad-tube', '["profile","email"]', nowIso, nowIso),
  ]);
}

async function startServer() {
  await ensureDevTestAccount();
  let vite = null;
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || `localhost:${PORT}`}`);

    if (isWorkerRoute(url.pathname)) {
      await handleWorkerRequest(req, res, url);
      return;
    }

    if (url.pathname.startsWith('/__local-preview')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    if (url.pathname.startsWith('/widget/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }

    if (vite) {
      const trace = previewAuthTrace(req, url.pathname, 200, [], process.env);
      if (trace) console.log('[preview-auth]', JSON.stringify(trace));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      vite.middlewares(req, res, () => {
        res.statusCode = 404;
        res.end('Not found');
      });
      return;
    }

    serveProductionStatic(req, res, url);
  });

  server.listen(PORT, HOST, () => {
    console.log(`Bansify Accounts (React + Vite + Cloudflare D1 Native) running on http://${HOST}:${PORT}`);
    console.log(`Local SQLite D1 database: ${DB_FILE}`);
    console.log(IS_PROD ? 'Serving production dist/ bundle' : 'Serving Vite React dev middleware (/signin, /signup, /me)');
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
