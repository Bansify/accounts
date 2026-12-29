/**
 * Client-side Web Crypto implementation for the 6-digit Browser Encryption Sync PIN.
 * Byte-for-byte compatible with Android `SyncPinCrypto.kt`.
 *
 * Security invariants:
 * - Never log, persist, or transmit plaintext `pin` or unwrapped `masterKey` (`kSync`).
 * - Encrypt the UTF-8 bytes of the 43-char Base64URL `masterKey` string (not raw 32 bytes).
 * - Zero intermediate typed-array buffers inside `finally` blocks.
 */

export const SYNC_PIN_KDF_ALGO = 'pbkdf2-sha256' as const;
export const DEFAULT_SYNC_PIN_ITERATIONS = 210_000;
export const MIN_SYNC_PIN_ITERATIONS = 100_000;
export const MAX_SYNC_PIN_ITERATIONS = 1_000_000;

const SALT_BYTES = 16;
const IV_BYTES = 12;
const MASTER_KEY_BYTES = 32;
const GCM_TAG_BITS = 128;

const WEAK_COMMON_PINS = new Set([
  '123123',
  '112233',
  '121212',
  '101010',
  '696969',
  '789456',
  '147258',
  '258000',
  '085200',
  '111222',
  '222333',
  '000111',
]);

export interface SyncKeyEnvelope {
  wrappedKey: string;
  salt: string;
  iv: string;
  pinAuthHash: string;
  kdfAlgo: typeof SYNC_PIN_KDF_ALGO;
  kdfIterations: number;
}

export interface SyncKeyChangePayload {
  currentPinAuthHash: string;
  wrappedKey: string;
  salt: string;
  iv: string;
  newPinAuthHash: string;
  kdfAlgo: typeof SYNC_PIN_KDF_ALGO;
  kdfIterations: number;
}

export interface DerivedSyncPinKeys {
  wrapKey: CryptoKey;
  pinAuthHash: string;
  aad: Uint8Array<ArrayBuffer>;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function zero(bytes: Uint8Array | null | undefined): void {
  if (bytes) bytes.fill(0);
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure Web Crypto is unavailable in this browser context.');
  }
  return subtle;
}

function normalizeAccountId(accountId: string): string {
  const trimmed = String(accountId ?? '').trim();
  return trimmed || 'default';
}

function isSequentialDigits(pin: string): boolean {
  let asc = true;
  let desc = true;
  for (let i = 1; i < pin.length; i++) {
    const prev = pin.charCodeAt(i - 1) - 48;
    const curr = pin.charCodeAt(i) - 48;
    if ((prev + 1) % 10 !== curr) asc = false;
    if ((prev + 9) % 10 !== curr) desc = false;
  }
  return asc || desc;
}

/** Validates a 6-digit Sync PIN and returns an error message, or null if acceptable. */
export function validateSyncPin(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) {
    return 'Enter exactly 6 digits (0-9).';
  }
  if (/^(\d)\1{5}$/.test(pin)) {
    return 'Choose a stronger PIN. Avoid repeating the same digit.';
  }
  if (isSequentialDigits(pin)) {
    return 'Choose a stronger PIN. Avoid simple sequences like 123456 or 654321.';
  }
  if (WEAK_COMMON_PINS.has(pin)) {
    return 'That PIN is too easy to guess. Choose a less common 6-digit PIN.';
  }
  return null;
}

/** Clamps and validates KDF iteration counts to the supported 100,000..1,000,000 range. */
export function clampKdfIterations(raw?: number | null): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return DEFAULT_SYNC_PIN_ITERATIONS;
  }
  const rounded = Math.round(raw);
  if (rounded < MIN_SYNC_PIN_ITERATIONS) return MIN_SYNC_PIN_ITERATIONS;
  if (rounded > MAX_SYNC_PIN_ITERATIONS) return MAX_SYNC_PIN_ITERATIONS;
  return rounded;
}

/** Standard Base64 encoding with padding and no newlines. */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

/** Standard Base64 decoding into a freshly allocated ArrayBuffer-backed Uint8Array. */
export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const clean = base64.replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/** Base64URL encoding without padding. */
export function bytesToBase64UrlNoPad(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function pbkdf2Sha256(
  inputUtf8: string,
  saltBytes: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const subtle = getSubtle();
  const inputBytes = encoder.encode(inputUtf8);
  try {
    const keyMaterial = await subtle.importKey('raw', inputBytes, 'PBKDF2', false, ['deriveBits']);
    const derived = await subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
      keyMaterial,
      256,
    );
    return new Uint8Array(derived);
  } finally {
    zero(inputBytes);
  }
}

/**
 * Derives the AES-GCM wrap CryptoKey and Base64URL pinAuthHash for an account + PIN + salt.
 */
export async function deriveSyncPinKeys(opts: {
  accountId: string;
  pin: string;
  saltBase64: string;
  iterations?: number | null;
}): Promise<DerivedSyncPinKeys> {
  if (!/^\d{6}$/.test(opts.pin)) {
    throw new Error('Sync PIN must be exactly 6 ASCII digits.');
  }
  const subtle = getSubtle();
  const cleanAccount = normalizeAccountId(opts.accountId);
  const iterations = clampKdfIterations(opts.iterations);
  const saltBytes = base64ToBytes(opts.saltBase64);
  if (saltBytes.length < 8) {
    zero(saltBytes);
    throw new Error('Invalid salt length.');
  }

  let wrapBytes: Uint8Array<ArrayBuffer> | null = null;
  let authBytes: Uint8Array<ArrayBuffer> | null = null;
  try {
    const [derivedWrap, derivedAuth] = await Promise.all([
      pbkdf2Sha256(`bansify.sync.pin.wrap.v1:${cleanAccount}:${opts.pin}`, saltBytes, iterations),
      pbkdf2Sha256(`bansify.sync.pin.verify.v1:${cleanAccount}:${opts.pin}`, saltBytes, iterations),
    ]);
    wrapBytes = derivedWrap;
    authBytes = derivedAuth;

    const wrapKey = await subtle.importKey(
      'raw',
      wrapBytes,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    const pinAuthHash = bytesToBase64UrlNoPad(authBytes);
    const aad = new Uint8Array(encoder.encode(`sync_pin_v1:${cleanAccount}`)) as Uint8Array<ArrayBuffer>;
    return { wrapKey, pinAuthHash, aad };
  } finally {
    zero(saltBytes);
    zero(wrapBytes);
    zero(authBytes);
  }
}

async function wrapMasterKeyString(
  masterKeyBase64Url: string,
  wrapKey: CryptoKey,
  aad: Uint8Array<ArrayBuffer>,
  ivBytes: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const subtle = getSubtle();
  // Critical: encrypt UTF-8 bytes of the 43-char Base64URL masterKey string, NOT raw 32 bytes.
  const plaintext = encoder.encode(masterKeyBase64Url);
  try {
    const ciphertext = await subtle.encrypt(
      { name: 'AES-GCM', iv: ivBytes, additionalData: aad, tagLength: GCM_TAG_BITS },
      wrapKey,
      plaintext,
    );
    return bytesToBase64(new Uint8Array(ciphertext));
  } finally {
    zero(plaintext);
  }
}

/**
 * Generates a fresh 32-byte masterKey (kSync), random 16-byte salt, and random 12-byte IV,
 * then wraps the 43-char Base64URL masterKey with AES-256-GCM.
 */
export async function createSyncKeyEnvelope(opts: {
  accountId: string;
  pin: string;
  iterations?: number | null;
}): Promise<SyncKeyEnvelope> {
  const validationError = validateSyncPin(opts.pin);
  if (validationError) {
    throw new Error(validationError);
  }
  const iterations = clampKdfIterations(opts.iterations);
  const saltBytes = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(SALT_BYTES)));
  const ivBytes = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(IV_BYTES)));
  const rawMaster = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(MASTER_KEY_BYTES)));

  let salt = '';
  let iv = '';
  let masterKeyBase64Url = '';
  try {
    salt = bytesToBase64(saltBytes);
    iv = bytesToBase64(ivBytes);
    masterKeyBase64Url = bytesToBase64UrlNoPad(rawMaster);
    const derived = await deriveSyncPinKeys({
      accountId: opts.accountId,
      pin: opts.pin,
      saltBase64: salt,
      iterations,
    });
    const wrappedKey = await wrapMasterKeyString(masterKeyBase64Url, derived.wrapKey, derived.aad, ivBytes);
    return {
      wrappedKey,
      salt,
      iv,
      pinAuthHash: derived.pinAuthHash,
      kdfAlgo: SYNC_PIN_KDF_ALGO,
      kdfIterations: iterations,
    };
  } finally {
    zero(saltBytes);
    zero(ivBytes);
    zero(rawMaster);
    masterKeyBase64Url = '';
  }
}

/**
 * Unwraps the 43-char Base64URL masterKey string strictly in memory using AES-256-GCM.
 * Throws if the PIN, salt, IV, ciphertext, tag, or accountId AAD does not match.
 */
export async function unwrapSyncKey(opts: {
  accountId: string;
  pin: string;
  wrappedKey: string;
  salt: string;
  iv: string;
  kdfIterations?: number | null;
}): Promise<string> {
  const subtle = getSubtle();
  const ivBytes = base64ToBytes(opts.iv);
  const cipherBytes = base64ToBytes(opts.wrappedKey);
  if (ivBytes.length !== IV_BYTES) {
    zero(ivBytes);
    zero(cipherBytes);
    throw new Error('Invalid IV length.');
  }

  let plainBytes: Uint8Array<ArrayBuffer> | null = null;
  try {
    const derived = await deriveSyncPinKeys({
      accountId: opts.accountId,
      pin: opts.pin,
      saltBase64: opts.salt,
      iterations: opts.kdfIterations,
    });
    const decrypted = await subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes, additionalData: derived.aad, tagLength: GCM_TAG_BITS },
      derived.wrapKey,
      cipherBytes,
    );
    plainBytes = new Uint8Array(decrypted);
    const masterKey = decoder.decode(plainBytes);
    if (!/^[A-Za-z0-9_-]{43}$/.test(masterKey)) {
      throw new Error('Decrypted sync key has an unexpected format.');
    }
    return masterKey;
  } finally {
    zero(ivBytes);
    zero(cipherBytes);
    zero(plainBytes);
  }
}

/**
 * Unwraps the existing masterKey with currentPin and re-wraps the exact same masterKey
 * under newPin with fresh random 16-byte salt, 12-byte IV, and 210,000 PBKDF2 iterations.
 */
export async function rewrapSyncKeyEnvelope(opts: {
  accountId: string;
  currentPin: string;
  currentPinAuthHash: string;
  newPin: string;
  wrappedKey: string;
  salt: string;
  iv: string;
  kdfIterations?: number | null;
}): Promise<SyncKeyChangePayload> {
  const newPinError = validateSyncPin(opts.newPin);
  if (newPinError) {
    throw new Error(newPinError);
  }
  const newSaltBytes = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(SALT_BYTES)));
  const newIvBytes = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(IV_BYTES)));
  let masterKey = '';
  try {
    masterKey = await unwrapSyncKey({
      accountId: opts.accountId,
      pin: opts.currentPin,
      wrappedKey: opts.wrappedKey,
      salt: opts.salt,
      iv: opts.iv,
      kdfIterations: opts.kdfIterations,
    });
    const newSalt = bytesToBase64(newSaltBytes);
    const newIv = bytesToBase64(newIvBytes);
    const newDerived = await deriveSyncPinKeys({
      accountId: opts.accountId,
      pin: opts.newPin,
      saltBase64: newSalt,
      iterations: DEFAULT_SYNC_PIN_ITERATIONS,
    });
    const wrappedKey = await wrapMasterKeyString(masterKey, newDerived.wrapKey, newDerived.aad, newIvBytes);
    return {
      currentPinAuthHash: opts.currentPinAuthHash,
      wrappedKey,
      salt: newSalt,
      iv: newIv,
      newPinAuthHash: newDerived.pinAuthHash,
      kdfAlgo: SYNC_PIN_KDF_ALGO,
      kdfIterations: DEFAULT_SYNC_PIN_ITERATIONS,
    };
  } finally {
    masterKey = '';
    zero(newSaltBytes);
    zero(newIvBytes);
  }
}
