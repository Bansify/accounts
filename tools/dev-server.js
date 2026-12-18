/**
 * =============================================================================
 * DEV SERVER - Local Wrangler proxy for built Vite SPA (`dist/`)
 * =============================================================================
 * Responsibilities:
 *   1. Serves built static files from `dist/` with SPA fallback (`/index.html`)
 *   2. Proxies `/api/*` and `/oauth/*` (except `/oauth/callback`) to `wrangler dev`
 *      on the same origin without CORS issues.
 *
 * Usage:
 *   npm run build && node tools/dev-server.js
 *   -> Website:  http://localhost:3000
 * =============================================================================
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 3000);
const WORKER_URL = process.env.WORKER_URL || 'http://127.0.0.1:8787';
const DIST_ROOT = path.join(import.meta.dirname, '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const isWorkerOAuthRoute = (pathname) => pathname.startsWith('/oauth/') && !pathname.startsWith('/oauth/callback');

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname.startsWith('/api/') || isWorkerOAuthRoute(url.pathname)) {
    const target = new URL(url.pathname + url.search, WORKER_URL);
    const proxyReq = http.request(target, { method: req.method, headers: req.headers }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });
    proxyReq.on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `API not reachable (${WORKER_URL}): ${err.message}` }));
    });
    req.pipe(proxyReq);
    return;
  }

  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const candidate = path.resolve(DIST_ROOT, rel);
  let filePath = null;
  if (candidate.startsWith(DIST_ROOT) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    filePath = candidate;
  } else if (!path.extname(url.pathname)) {
    const fallback = path.join(DIST_ROOT, 'index.html');
    if (fs.existsSync(fallback)) filePath = fallback;
  }

  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1 style="font-family:sans-serif">404 - Not found</h1><p><a href="/signin">Bansify Accounts</a></p>');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  Bansify Accounts dev proxy ready!');
  console.log(`     Website:  http://localhost:${PORT}  (/signin, /signup, /me)`);
  console.log(`     API:      ${WORKER_URL}  (proxied at /api + /oauth)`);
  console.log('');
  console.log('  (Ensure local Worker is running: cd cloudflare-worker && npx wrangler dev)');
  console.log('');
});
