/**
 * =============================================================================
 * BACKBLAZE B2 AVATAR STORAGE TESTS
 * =============================================================================
 * The Worker talks to B2 over `fetch`, so these tests replace `globalThis.fetch`
 * with an in-memory bucket and assert on the signed requests it receives.
 *
 * Covered:
 *   1. Avatar upload writes `accounts/avatars/<userId>` and clears the D1 blob.
 *   2. `GET /api/avatars/:id` serves bytes from B2 with ETag and 304 support.
 *   3. `DELETE /api/auth/avatar` clears B2, D1 and `profiles.avatar_url`.
 *   4. `POST /api/auth/delete-account` removes the B2 object.
 *   5. Requests are path-style and SigV4 signed (no credentials in the URL).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createLocalD1 } from '../tools/local-d1.mjs';
import worker from '../cloudflare-worker/src/index.ts';

const realFetch = globalThis.fetch;

function installB2Mock() {
  const objects = new Map();
  const requests = [];

  globalThis.fetch = async (input, init = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.includes('backblazeb2.com')) return realFetch(input, init);

    const parsed = new URL(url);
    const key = decodeURIComponent(parsed.pathname.replace(/^\/[^/]+\//, ''));
    const method = (init.method || 'GET').toUpperCase();
    const headers = init.headers || {};
    requests.push({ method, url, key, headers });

    if (method === 'PUT') {
      objects.set(key, { bytes: new Uint8Array(init.body), type: headers['content-type'] || 'application/octet-stream' });
      return new Response('', { status: 200, headers: { etag: '"b2-etag"' } });
    }
    if (method === 'DELETE') {
      objects.delete(key);
      return new Response(null, { status: 204 });
    }
    const object = objects.get(key);
    if (!object) return new Response('missing', { status: 404 });
    return new Response(object.bytes, {
      status: 200,
      headers: { 'content-type': object.type, etag: '"b2-etag"' },
    });
  };

  return { objects, requests, restore: () => { globalThis.fetch = realFetch; } };
}

function makeEnv() {
  return {
    DB: createLocalD1(':memory:'),
    APP_DOMAIN: 'bansify.com',
    AUTH_HUB_URL: 'https://accounts.bansify.com',
    API_DOMAIN: 'api.bansify.com',
    JWT_SECRET: 'test-production-grade-random-secret-key-48-chars-long',
    SSO_PROXY_TOKEN: 'synthetic-proxy-secret-for-tests-only-2026',
    MAIL_INTERNAL_TOKEN: 'mail-shared-internal-secret-token',
    DEV_MODE: 'true',
    B2_ENDPOINT: 's3.us-east-005.backblazeb2.com',
    B2_REGION: 'us-east-005',
    B2_BUCKET: 'bansify',
    B2_KEY_ID: 'test-key-id',
    B2_APPLICATION_KEY: 'test-application-key',
  };
}

async function apiCall(env, path, { method = 'GET', body, headers = {} } = {}) {
  const reqHeaders = new Headers(headers);
  reqHeaders.set('X-Gothwad-Proxy-Token', env.SSO_PROXY_TOKEN);
  if (body !== undefined && !reqHeaders.has('Content-Type')) reqHeaders.set('Content-Type', 'application/json');
  const request = new Request(`https://accounts.bansify.com${path}`, {
    method,
    headers: reqHeaders,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  return worker.fetch(request, env);
}

async function signUp(env, username) {
  const response = await apiCall(env, '/api/auth/signup', {
    method: 'POST',
    body: {
      first_name: 'Test',
      last_name: 'User',
      username,
      password: 'SuperStrongPassword!1',
      recovery_email: `${username}@personal.example`,
    },
  });
  assert.equal(response.status, 201, `signup failed for ${username}`);
  return response.json();
}

const PNG_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PNG_BASE64 = PNG_BYTES.toString('base64');

test('B2 avatar lifecycle: upload, serve, ETag 304, remove, delete-account cleanup', async () => {
  const mock = installB2Mock();
  try {
    const env = makeEnv();
    const signup = await signUp(env, 'b2user');
    const auth = { Authorization: `Bearer ${signup.access_token}` };
    const userId = signup.user.id;

    // 1. Upload writes to B2 and clears the D1 blob.
    const upload = await apiCall(env, '/api/auth/avatar', {
      method: 'POST',
      headers: auth,
      body: { image_base64: `data:image/png;base64,${PNG_BASE64}`, mime: 'image/png' },
    });
    assert.equal(upload.status, 200);
    const uploadData = await upload.json();
    assert.equal(uploadData.ok, true);
    assert.match(uploadData.avatar_url, /\/api\/avatars\/[^?]+\?v=[0-9a-f]{16}$/);

    const key = `accounts/avatars/${userId}`;
    assert.ok(mock.objects.has(key), 'avatar was not written to the B2 prefix');
    assert.deepEqual(Buffer.from(mock.objects.get(key).bytes), PNG_BYTES);

    const putRequest = mock.requests.find((r) => r.method === 'PUT');
    assert.ok(putRequest, 'no PUT request reached B2');
    assert.match(putRequest.url, /^https:\/\/s3\.us-east-005\.backblazeb2\.com\/bansify\/accounts\/avatars\//);
    assert.match(putRequest.headers.Authorization, /^AWS4-HMAC-SHA256 Credential=test-key-id\/\d{8}\/us-east-005\/s3\/aws4_request, /);
    assert.equal(putRequest.url.includes('test-application-key'), false, 'secret leaked into the URL');

    const d1Rows = await env.DB.prepare('SELECT COUNT(*) AS c FROM user_avatars WHERE user_id = ?').bind(userId).first('c');
    assert.equal(d1Rows, 0, 'legacy D1 avatar row was not cleared');

    // 2. Serve from B2 with cache headers and ETag.
    const served = await apiCall(env, `/api/avatars/${userId}?v=1`);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('Content-Type'), 'image/png');
    assert.match(served.headers.get('ETag') || '', /b2-etag/);
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), PNG_BYTES);

    const etag = served.headers.get('ETag');
    const notModified = await apiCall(env, `/api/avatars/${userId}?v=1`, { headers: { 'If-None-Match': etag } });
    assert.equal(notModified.status, 304);

    // 3. Removing the photo clears B2, D1 and the profile URL.
    const removed = await apiCall(env, '/api/auth/avatar', { method: 'DELETE', headers: auth });
    assert.equal(removed.status, 200);
    assert.equal((await removed.json()).avatar_url, null);
    assert.equal(mock.objects.has(key), false, 'B2 object survived removal');
    const profileUrl = await env.DB.prepare('SELECT avatar_url FROM profiles WHERE id = ?').bind(userId).first('avatar_url');
    assert.equal(profileUrl, null);

    // 4. Account deletion removes the object too.
    const uploadAgain = await apiCall(env, '/api/auth/avatar', {
      method: 'POST',
      headers: auth,
      body: { image_base64: `data:image/png;base64,${PNG_BASE64}`, mime: 'image/png' },
    });
    assert.equal(uploadAgain.status, 200);
    assert.ok(mock.objects.has(key));

    const deleted = await apiCall(env, '/api/auth/delete-account', {
      method: 'POST',
      headers: auth,
      body: { password: 'SuperStrongPassword!1' },
    });
    assert.equal(deleted.status, 200);
    assert.equal(mock.objects.has(key), false, 'B2 object survived account deletion');
  } finally {
    mock.restore();
  }
});

test('without B2 configuration the D1 fallback still serves avatars', async () => {
  const env = makeEnv();
  delete env.B2_ENDPOINT;
  const signup = await signUp(env, 'd1user');
  const auth = { Authorization: `Bearer ${signup.access_token}` };

  const upload = await apiCall(env, '/api/auth/avatar', {
    method: 'POST',
    headers: auth,
    body: { image_base64: `data:image/png;base64,${PNG_BASE64}`, mime: 'image/png' },
  });
  assert.equal(upload.status, 200);

  const stored = await env.DB.prepare('SELECT byte_size FROM user_avatars WHERE user_id = ?')
    .bind(signup.user.id)
    .first('byte_size');
  assert.equal(stored, PNG_BYTES.length);

  const served = await apiCall(env, `/api/avatars/${signup.user.id}`);
  assert.equal(served.status, 200);
  const body = Buffer.from(await served.arrayBuffer());
  assert.equal(createHash('sha256').update(body).digest('hex'), createHash('sha256').update(PNG_BYTES).digest('hex'));
});

test('frontend PhotoEditorDialog uses DELETE /auth/avatar for photo removal and Worker allows CORS DELETE', () => {
  const editor = readFileSync('src/pages/dashboard/PhotoEditorDialog.tsx', 'utf8');
  assert.match(editor, /api\.delete<[^>]+>\('\/auth\/avatar'\)/);
  assert.doesNotMatch(editor, /avatar_url:\s*''/);
  const httpTs = readFileSync('cloudflare-worker/src/http.ts', 'utf8');
  assert.match(httpTs, /Access-Control-Allow-Methods',\s*'[^']*DELETE/);
});
