/**
 * =============================================================================
 * BANSIFY ACCOUNTS - CORE TYPES & MULTI-ACCOUNT SESSION MODELS (`a`..`j` / `u/0..9`)
 * =============================================================================
 */

export interface D1Meta {
  changes?: number;
  duration?: number;
  last_row_id?: number;
}

export interface D1Result<T = Record<string, any>> {
  results?: T[];
  success: boolean;
  meta?: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, any>>(colName?: string): Promise<T | null>;
  all<T = Record<string, any>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec?(query: string): Promise<unknown>;
}

export interface R2ObjectBody {
  httpEtag: string;
  httpMetadata?: { contentType?: string };
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(key: string): Promise<void>;
}

export interface Env {
  DB: D1Database;
  AVATARS_BUCKET?: R2Bucket;
  /** Backblaze B2 endpoint host, e.g. s3.us-east-005.backblazeb2.com */
  B2_ENDPOINT?: string;
  /** Backblaze B2 region, e.g. us-east-005 */
  B2_REGION?: string;
  /** Shared Backblaze B2 bucket name (also used by the Mail Worker) */
  B2_BUCKET?: string;
  /** Backblaze B2 application key ID (Worker secret) */
  B2_KEY_ID?: string;
  /** Backblaze B2 application key (Worker secret) */
  B2_APPLICATION_KEY?: string;
  APP_DOMAIN: string;
  AUTH_HUB_URL: string;
  API_DOMAIN: string;
  RESEND_FROM: string;
  DEV_MODE: string;
  ALLOWED_ORIGINS?: string;
  JWT_SECRET: string;
  TURNSTILE_REQUIRED?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  OAUTH_CUSTOM_SCHEMES?: string;
  ANDROID_ASSETLINKS_JSON?: string;
  TRUSTED_APPS_SIGNING_JWK?: string;
  TRUSTED_APPS_KEY_ID?: string;
  RESEND_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  SSO_PROXY_TOKEN?: string;
  MAIL_INTERNAL_TOKEN?: string;
  /** Optional server-side secret pepper for Sync PIN verifier v2 (HMAC-SHA256). */
  SYNC_PIN_PEPPER?: string;
}

export const ACCOUNT_SLOTS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] as const;
export type AccountSlot = (typeof ACCOUNT_SLOTS)[number];
export const ACCOUNTS_COOKIE_NAME = 'bansify_accounts';
export const ACTIVE_COOKIE_NAME = 'bansify_active';
export const ACCESS_COOKIE_NAME = 'bansify_at';
export const REFRESH_COOKIE_NAME = 'bansify_rt';
export const SID_COOKIE_NAME = 'bansify_sid';
export const LEGACY_ACCOUNTS_COOKIE_NAME = 'gothwad_accounts';
export const LEGACY_ACTIVE_COOKIE_NAME = 'gothwad_active';
export const LEGACY_ACCESS_COOKIE_NAME = 'gothwad_at';
export const LEGACY_REFRESH_COOKIE_NAME = 'gothwad_rt';
export const LEGACY_SID_COOKIE_NAME = 'gothwad_sid';
export const MULTI_ACCOUNT_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
export const MAX_ACCOUNTS_PER_GOOGLE = 5;

export interface AccountCookieEntry {
  slot: AccountSlot;
  username: string;
  firstName: string;
  lastName: string;
  addedAt: string;
  lastUsedAt: string;
}

export interface SlotCredentials {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  remember: boolean;
}

export interface PublicAccountSummary {
  id: AccountSlot;
  authuser: number;
  username: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  avatar_url: string | null;
  accountUrl: string;
  lastUsedAt: string;
}

export interface VerifiedBrowserSlot {
  slot: AccountSlot;
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  addedAt: string;
  lastUsedAt: string;
  creds: SlotCredentials;
  rotated: boolean;
  profile?: Record<string, any> | null;
}

export interface SessionUser {
  id: string;
  username: string;
  sessionId: string | null;
}

export type ResponseWrapper = (res: Response, newCookies?: string[]) => Response;
