/**
 * =============================================================================
 * BACKBLAZE B2 (S3-COMPATIBLE) CLIENT - ZERO DEPENDENCIES
 * =============================================================================
 * AWS Signature Version 4 built on WebCrypto only. No aws-sdk, no polyfills.
 *
 * Always uses path-style URLs (`https://<endpoint>/<bucket>/<key>`) because the
 * shared bucket name is mixed case and virtual-hosted URLs break TLS or get
 * lowercased by URL parsers.
 *
 * Credentials never leave the Worker: browsers only ever talk to
 * `accounts.bansify.com/api/avatars/...`, so all reads flow through Cloudflare
 * and qualify for the Cloudflare + Backblaze Bandwidth Alliance (zero egress).
 */

import type { Env } from './types.ts';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

/** Copy a typed array into an exact ArrayBuffer (WebCrypto and BodyInit both want one). */
function exactBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer as ArrayBuffer;
}

/** Lowercase hex SHA-256 of a string or byte buffer. */
export async function sha256HexOf(data: string | Uint8Array | ArrayBuffer): Promise<string> {
  const bytes = typeof data === 'string' ? encoder.encode(data) : new Uint8Array(data);
  return toHex(await crypto.subtle.digest('SHA-256', exactBuffer(bytes)));
}

async function hmac(key: Uint8Array | string, data: string): Promise<Uint8Array> {
  const raw = typeof key === 'string' ? exactBuffer(encoder.encode(key)) : exactBuffer(key);
  const cryptoKey = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data)));
}

async function signingKey(secret: string, datestamp: string, region: string): Promise<Uint8Array> {
  const kDate = await hmac(`AWS4${secret}`, datestamp);
  const kRegion = await hmac(kDate, region);
  const kService = await hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

/** True only when every B2 value is present, so tests and local dev keep working. */
export function b2Configured(env: Env): boolean {
  return Boolean(env.B2_ENDPOINT && env.B2_REGION && env.B2_BUCKET && env.B2_KEY_ID && env.B2_APPLICATION_KEY);
}

/** RFC 3986 encoding for the SigV4 canonical URI: encode each segment, keep slashes. */
function encodePath(path: string): string {
  return path
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`),
    )
    .join('/');
}

function endpointHost(env: Env): string {
  return String(env.B2_ENDPOINT || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function objectPath(env: Env, key: string): string {
  return `/${env.B2_BUCKET}/${key}`;
}

function objectUrl(env: Env, key: string): string {
  return `https://${endpointHost(env)}/${encodePath(String(env.B2_BUCKET))}/${encodePath(key)}`;
}

async function sign(
  env: Env,
  method: string,
  key: string,
  payloadHash: string,
  contentType?: string,
): Promise<Record<string, string>> {
  const host = endpointHost(env);
  const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const datestamp = amzDate.slice(0, 8);

  const headers: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) headers['content-type'] = contentType;

  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((name) => `${name}:${headers[name]}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalRequest = [
    method,
    encodePath(objectPath(env, key)),
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const scope = `${datestamp}/${env.B2_REGION}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256HexOf(canonicalRequest)].join('\n');
  const signatureBytes = await hmac(
    await signingKey(String(env.B2_APPLICATION_KEY), datestamp, String(env.B2_REGION)),
    stringToSign,
  );
  const signature = toHex(signatureBytes);

  const out: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${env.B2_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) out['content-type'] = contentType;
  return out;
}

export interface B2Object {
  bytes: Uint8Array;
  contentType: string;
  etag: string;
}

/** Upload an object. Throws with the B2 status code and body when it fails. */
export async function b2PutObject(
  env: Env,
  key: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<{ etag: string }> {
  const payloadHash = await sha256HexOf(bytes);
  const headers = await sign(env, 'PUT', key, payloadHash, contentType);
  const response = await fetch(objectUrl(env, key), { method: 'PUT', headers, body: exactBuffer(bytes) });
  if (!response.ok) {
    throw new Error(`B2 PUT ${key} failed with ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
  return { etag: (response.headers.get('etag') || '').replace(/"/g, '') };
}

/** Read an object, or null when it does not exist. */
export async function b2GetObject(env: Env, key: string): Promise<B2Object | null> {
  const headers = await sign(env, 'GET', key, EMPTY_SHA256);
  const response = await fetch(objectUrl(env, key), { method: 'GET', headers });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`B2 GET ${key} failed with ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  return {
    bytes,
    contentType: response.headers.get('content-type') || 'application/octet-stream',
    etag: (response.headers.get('etag') || (await sha256HexOf(bytes))).replace(/"/g, ''),
  };
}

/** Delete an object. A missing object is treated as success. */
export async function b2DeleteObject(env: Env, key: string): Promise<void> {
  const headers = await sign(env, 'DELETE', key, EMPTY_SHA256);
  const response = await fetch(objectUrl(env, key), { method: 'DELETE', headers });
  if (!response.ok && response.status !== 404) {
    throw new Error(`B2 DELETE ${key} failed with ${response.status}`);
  }
}
