/**
 * =============================================================================
 * MIGRATE D1 `user_avatars` ROWS INTO BACKBLAZE B2
 * =============================================================================
 * Safe order of operations, per user:
 *   1. Read the avatar bytes from D1.
 *   2. Upload them to `accounts/avatars/<userId>` in the shared B2 bucket.
 *   3. Read the object back and compare SHA-256 before touching D1.
 *   4. Only then delete the D1 row, freeing database space.
 *
 * Usage:
 *   B2_ENDPOINT=s3.us-east-005.backblazeb2.com \
 *   B2_REGION=us-east-005 \
 *   B2_BUCKET=bansify \
 *   B2_KEY_ID=... B2_APPLICATION_KEY=... \
 *   node tools/migrate-avatars-to-b2.mjs [--dry-run]
 *
 * Requires an authenticated `wrangler` CLI (npx wrangler whoami).
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';

const run = promisify(execFile);
const encoder = new TextEncoder();
const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const DRY_RUN = process.argv.includes('--dry-run');

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

const config = {
  endpoint: requireEnv('B2_ENDPOINT').replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
  region: requireEnv('B2_REGION'),
  bucket: requireEnv('B2_BUCKET'),
  keyId: requireEnv('B2_KEY_ID'),
  applicationKey: requireEnv('B2_APPLICATION_KEY'),
};

const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');

function encodePath(path) {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

async function hmac(key, data) {
  const raw = typeof key === 'string' ? encoder.encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data)));
}

async function signedHeaders(method, key, payloadHash, contentType) {
  const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const datestamp = amzDate.slice(0, 8);
  const headers = { host: config.endpoint, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  if (contentType) headers['content-type'] = contentType;

  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
  const signed = names.join(';');
  const canonicalPath = encodePath(`/${config.bucket}/${key}`);
  const canonicalRequest = [method, canonicalPath, '', canonicalHeaders, signed, payloadHash].join('\n');

  const scope = `${datestamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(encoder.encode(canonicalRequest))].join('\n');

  let k = await hmac(`AWS4${config.applicationKey}`, datestamp);
  k = await hmac(k, config.region);
  k = await hmac(k, 's3');
  k = await hmac(k, 'aws4_request');
  const signature = Buffer.from(await hmac(k, stringToSign)).toString('hex');

  const out = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.keyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
  };
  if (contentType) out['content-type'] = contentType;
  return out;
}

function objectUrl(key) {
  return `https://${config.endpoint}/${encodePath(config.bucket)}/${encodePath(key)}`;
}

async function putObject(key, bytes, contentType) {
  const headers = await signedHeaders('PUT', key, sha256Hex(bytes), contentType);
  const response = await fetch(objectUrl(key), { method: 'PUT', headers, body: bytes });
  if (!response.ok) throw new Error(`PUT ${key} failed: ${response.status} ${(await response.text()).slice(0, 200)}`);
}

async function getObject(key) {
  const headers = await signedHeaders('GET', key, EMPTY_SHA256);
  const response = await fetch(objectUrl(key), { method: 'GET', headers });
  if (!response.ok) throw new Error(`GET ${key} failed: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function d1(command) {
  const { stdout } = await run('npx', ['wrangler', 'd1', 'execute', 'accounts', '--remote', '--json', '--command', command], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const parsed = JSON.parse(stdout);
  const first = Array.isArray(parsed) ? parsed[0] : parsed;
  return first?.results || [];
}

async function main() {
  console.log(`Reading D1 user_avatars rows (dry run: ${DRY_RUN})`);
  const rows = await d1('SELECT user_id, mime_type, etag, hex(data) AS hex_data FROM user_avatars');
  console.log(`Found ${rows.length} avatar row(s) in D1`);

  let migrated = 0;
  let skipped = 0;
  const verifiedUserIds = [];

  for (const row of rows) {
    const userId = String(row.user_id || '');
    if (!userId || !row.hex_data) {
      skipped += 1;
      continue;
    }

    const bytes = new Uint8Array(Buffer.from(String(row.hex_data), 'hex'));
    const key = `accounts/avatars/${userId}`;

    if (DRY_RUN) {
      console.log(`[dry-run] would upload ${key} (${bytes.byteLength} bytes, ${row.mime_type || 'image/jpeg'})`);
      continue;
    }

    try {
      await putObject(key, bytes, String(row.mime_type || 'image/jpeg'));
      const readBack = await getObject(key);
      if (sha256Hex(readBack) !== sha256Hex(bytes)) {
        console.error(`[verify] SHA-256 mismatch for ${key}; keeping the D1 row`);
        skipped += 1;
        continue;
      }
      verifiedUserIds.push(userId);
      migrated += 1;
      console.log(`[ok] ${key} verified (${bytes.byteLength} bytes)`);
    } catch (error) {
      console.error(`[error] ${key}: ${error.message}; keeping the D1 row`);
      skipped += 1;
    }
  }

  if (DRY_RUN || verifiedUserIds.length === 0) {
    console.log(`Done. migrated=${migrated} skipped=${skipped} (no D1 rows were deleted)`);
    return;
  }

  console.log(`Deleting ${verifiedUserIds.length} verified D1 row(s)`);
  const list = verifiedUserIds.map((id) => `'${id.replace(/'/g, "''")}'`).join(',');
  await d1(`DELETE FROM user_avatars WHERE user_id IN (${list})`);

  const remaining = await d1('SELECT COUNT(*) AS remaining FROM user_avatars');
  console.log(`Done. migrated=${migrated} skipped=${skipped} remaining_in_d1=${remaining[0]?.remaining ?? 'unknown'}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
