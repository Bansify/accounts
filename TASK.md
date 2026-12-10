# ✅ TASK.md — Live Status & Task Board

> **⚠️ MANDATORY RULES FOR EVERY AI SESSION:**
> 1. Always update this file (`✅ DONE` + `🔜 NEXT UP`) cleanly **before** finishing work.
> 2. **🚨 RULE #0 (100% PURE ENGLISH ONLY):** Every UI string, button, modal, error message, code comment, SQL comment, test, and Markdown file across the entire repository MUST be in **100% pure, idiomatic English** (zero Hindi / Hinglish anywhere — enforced automatically by `npm test`!).
> 3. **🚨 RULE #8 (STRICT `<= 500` LINES PER FILE):** Keep every file (`TS`, `JS`, `HTML`, `CSS`, `SQL`, `Test`, `MD`) **`<= 500` lines** (enforced automatically by `npm test`!). Archive older completed session logs into **[`docs/TASK_HISTORY.md`](docs/TASK_HISTORY.md)**.
>
> Engineering guide: [`AGENTS.md`](AGENTS.md) · Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Simplification Plan: [`docs/SIMPLIFICATION_PLAN.md`](docs/SIMPLIFICATION_PLAN.md)

**Last updated:** 2026-12-10 — 4-Phase Accounts Simplification & D1 Optimization Completed

---

## 📊 STATUS SUMMARY

| Step | Feature | Status |
|------|---------|--------|
| 1–2.8 | Core Accounts, D1 Native Auth, Multi-Account SSO (`/u/0..5`), Universal Menu (`v2.4`) | ✅ DONE |
| 3 | First-Party OAuth + PKCE (`Bansify/drive`, `Bansify/notes`, Browser, TWA `assetlinks.json`) | ✅ DONE |
| 4 | **4-Phase Simplification & D1 Optimization (Passkeys/MFA/Android removed, 1 Google link, Edge rate limits, Consolidated sessions, Migration `0018`)** | ✅ **DONE (`refactor/simplify-accounts`)** |
| 5 | Optional Future Upgrade: Migrate `user_avatars` BLOBs from D1 to Cloudflare R2 | 🔜 PLANNED ([`docs/AVATARS_R2.md`](docs/AVATARS_R2.md)) |

---

## ✅ DONE (Newest First)

### 4-Phase Accounts Simplification & D1 Free-Tier Optimization (2026-12-10)
- **Phase 1 — D1 Read/Write Bleed Fix & Documentation:**
  - Documented [`docs/SIMPLIFICATION_PLAN.md`](docs/SIMPLIFICATION_PLAN.md) and deferred R2 avatar plan [`docs/AVATARS_R2.md`](docs/AVATARS_R2.md).
  - Removed cold-start D1 DDL/seed writes in `db.ts` and `native-db.ts`, eliminated duplicate `fetchProfile()` on `GET /auth/me`, added short-TTL `caches.default` identity cache (`edge-cache.ts`), amortized `account_activity` trimming, and fixed external font links on entry HTML.
- **Phase 2 — Passkeys, TOTP MFA, Native Android App & Mobile API Removal:**
  - Deleted Passkeys (`@simplewebauthn/server`), Authenticator TOTP MFA (`otpauth`, `jsqr`, `qrcode-generator`), native `android/`, `.github/workflows/build-twa.yml`, and custom `/api/mobile/*` endpoints while keeping static `/.well-known/assetlinks.json` for `bansifywrap` TWA apps and `/oauth/*` PKCE intact.
  - Shrunk bundled Worker size from `~1,019 KB` down to `~214 KB` (`~135 KB` minified).
- **Phase 3 — Single Google Link, Stateless Cookies, Edge Rate Limiting & Session Consolidation:**
  - Moved auth rate limiting off D1 (`auth_rate_limits`) into `caches.default` + isolate `WeakMap` (`auth-rate-limit.ts`).
  - Replaced `auth_google_*` (8 tables) with direct `users.google_sub`, `users.google_email`, `users.created_passwordless`, stateless signed JWT proof/flow cookies (`google-proofs.ts`), and `used_nonces`. Enforced max **1 connected Google account** per Bansify user.
  - Replaced `verified_recovery_emails` and `recovery_email_changes` with `profiles.recovery_email_verified` + `profiles.recovery_token_jti` and signed verification JWTs (`auth-recovery-change.ts`).
  - Consolidated `auth_refresh_tokens` onto `user_sessions` (`refresh_token_hash`, `prev_token_hash`, `prev_grace_until`, `expires_at`), eliminating 60% of refresh queries and leak rows.
- **Phase 4 — Safe D1 Migration (`0018_simplify_accounts.sql`) & Production Verification:**
  - Exported a pre-migration D1 backup snapshot via Cloudflare D1 Export API and tested [`migrations/0018_simplify_accounts.sql`](migrations/0018_simplify_accounts.sql) cleanly (`tests/migration-0018.test.mjs`).
  - Applied `0018_simplify_accounts.sql` against live `accounts` D1 (`392aacf8-1b43-490a-9519-ced4daf5a40f`), preserving all `59` users, `35` Google links, `31` verified recovery emails, and `98` active refresh sessions while dropping 18 legacy tables (`31 -> 13` tables, `1.12 MB -> 745 KB`).

---

## 🔜 NEXT UP
- Optional: When ready to enable Cloudflare R2 for profile photos, follow [`docs/AVATARS_R2.md`](docs/AVATARS_R2.md).
