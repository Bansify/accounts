# Bansify Accounts Simplification & D1 Optimization Plan

> **Goal:** Trim unnecessary complexity from `Bansify/accounts` and cut D1 reads/writes by **90%+** so Cloudflare's free tier sustains thousands of users reliably while preserving **100% compatibility** with `Bansify/mail`, `Bansify/drive`, `Bansify/notes`, `Bansify/pay`, and `bansifywrap` TWA apps.

---

## Baseline Audit (Observed 2026-12-10)

- **D1 Database (`accounts` / `392aacf8-1b43-490a-9519-ced4daf5a40f`):**
  - `1,118,208` bytes (`~1.12 MB`), `31` tables + `62` indexes (`93` SQLite B-trees, `4,096`-byte page size).
  - `59` users, `6` avatars in D1 (`100,327` bytes - R2 migration deferred; see [`docs/AVATARS_R2.md`](AVATARS_R2.md)).
  - Dead/unpurged rows: `109/109` (`100%`) `oauth_auth_codes`, `161/259` (`62%`) `auth_refresh_tokens`, `66/146` (`45%`) `oauth_refresh_tokens`, `111` `user_sessions`, `316` `account_activity`.
- **Live 3-Day D1 Telemetry (`d1AnalyticsAdaptiveGroups` & `d1QueriesAdaptiveGroups`):**
  - Peak day: `49,390` read queries (`136,776` rows read) and `6,060` write queries (`13,555` rows written) on `2026-12-08`; `171,850` rows read on `2026-12-09`.
  - **#1 Write Leak (~80%+ of writes):** Runtime cold-start bootstrap in `db.ts` and `native-db.ts` executed `CREATE TABLE/INDEX` and `INSERT/UPDATE ecosystem_apps` (`13,178 + 3,903 = 17,081` rows written and `>100K` rows read across 3 days).
  - **#2 Read Leak (`266,401` rows read):** `fetchProfile()` in `users.ts` ran 3 correlated subqueries (including scanning `account_activity`), invoked per-slot by `inspectBrowserAccounts()` and duplicated in `GET /auth/me`.
  - **#3 Rate-Limit Write Leak (`2,331` rows written):** `auth_rate_limits` performed an upsert + cleanup delete in D1 on login/discovery requests.
- **Worker Bundle Size:** `~1,015.7 KB` (`@simplewebauthn/server` + `otpauth` + mobile/MFA/passkey handlers).

---

## Target Ecosystem Boundaries (Strictly Preserved)

- **Cookie SSO (`.bansify.com`):** `/api/auth/me`, `/api/auth/accounts`, `/api/auth/switch`, `/api/auth/signout`, `/api/auth/accounts/:id/signout`, `/u/0..5`, `X-Gothwad-Authuser` / `X-Bansify-Authuser`.
- **Standard OAuth 2.0 + PKCE:** `/oauth/authorize`, `/oauth/decision`, `/oauth/token`, `/oauth/userinfo`, `/oauth/revoke` (used by `Bansify/notes` and native apps such as Drive/Browser).
- **Widget & Internal Lookup:** `/widget/account-menu.js`, `/api/internal/usernames/:username`, `/avatars/:id`, `/api/health`, static `/.well-known/assetlinks.json` for `bansifywrap` TWA apps.

---

## Execution Phases

1. **Phase 1 - Documentation & Zero-Breaking-Change D1 Read/Write Bleed Fix**
   - Document this plan and [`docs/AVATARS_R2.md`](AVATARS_R2.md).
   - Eliminate cold-start D1 DDL/seed writes on already-initialized D1 databases while preserving empty-DB test initialization.
   - Remove duplicate `fetchProfile()` call on `GET /auth/me`, avoid redundant per-slot profile scans on single-slot checks, add short-TTL edge caching (`caches.default`) with mutation invalidation, and optimize refresh/activity cleanup (`DELETE` instead of retaining dead tokens).
   - Fix the baseline external-font test regression on `web/signin/index.html` and `web/signup/index.html`.
2. **Phase 2 - Remove Passkeys, TOTP MFA, Android APK & Custom Mobile APIs**
   - Remove Passkeys (`auth_passkeys*`, `@simplewebauthn/server`, routes, UI), Authenticator TOTP MFA (`auth_mfa_*`, `otpauth`, `qrcode.js`, per-session MFA SQL checks, UI), `android/`, `.github/workflows/build-twa.yml`, and custom `/api/mobile/*` routes.
   - Keep `/.well-known/assetlinks.json` static and `/oauth/*` PKCE intact.
3. **Phase 3 - Simplify Google Sign-In (`3 -> 1`), Rate Limits & Web UI**
   - Enforce max **1 Google account** per Bansify account backed by direct user columns (`google_sub`, `google_email`) and stateless signed/encrypted PKCE/ticket cookies (eliminating the 8-table Google flow/guard/ticket complex).
   - Replace D1 `auth_rate_limits` with lightweight Edge Cache/Workers rate limiting (`0` D1 writes), and replace `recovery_email_changes` / `verified_recovery_emails` with a column + signed verification token.
   - Clean up `web/me`, `web/signin`, and `web/signup` UI + rebuild bundles.
4. **Phase 4 - Safe D1 Consolidation Migration & Production Verification**
   - Backfill existing live users (`google_sub`, `google_email`, `password_changed_at`, `recovery_email_verified`), consolidate `user_sessions` + refresh hash, purge dead tables down to core `6-7` tables (`user_avatars` kept until R2).
   - Verify live `api.bansify.com`, `accounts.bansify.com`, D1 telemetry, and update `README.md`, `AGENTS.md`, and `TASK.md`.
