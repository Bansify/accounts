# ✅ TASK.md - Live Status & Task Board

> **⚠️ MANDATORY RULES FOR EVERY AI SESSION:**
> 1. Always update this file (`✅ DONE` + `🔜 NEXT UP`) cleanly **before** finishing work.
> 2. **🚨 RULE #0 (100% PURE ENGLISH ONLY):** Every UI string, button, modal, error message, code comment, SQL comment, test, and Markdown file across the entire repository MUST be in **100% pure, idiomatic English** (zero Hindi / Hinglish anywhere - enforced automatically by `npm test`!).
> 3. **🚨 RULE #8 (STRICT `<= 500` LINES PER FILE):** Keep every file (`TS`, `JS`, `HTML`, `CSS`, `SQL`, `Test`, `MD`) **`<= 500` lines** (enforced automatically by `npm test`!). Archive older completed session logs into **[`docs/TASK_HISTORY.md`](docs/TASK_HISTORY.md)**.
>
> Engineering guide: [`AGENTS.md`](AGENTS.md) · Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · Simplification Plan: [`docs/SIMPLIFICATION_PLAN.md`](docs/SIMPLIFICATION_PLAN.md)

**Last updated:** 2027-01-02 - Clean desktop sidebar/header layout with search pill and restored right-side app dock

---

## 📊 STATUS SUMMARY

| Step | Feature | Status |
|------|---------|--------|
| 1-2.8 | Core Accounts, D1 Native Auth, Multi-Account SSO (`/u/0..9`), Universal Menu (`v2.4`) | ✅ DONE |
| 3 | First-Party OAuth + PKCE (`Bansify/drive`, `Bansify/notes`, Browser, TWA `assetlinks.json`) | ✅ DONE |
| 4 | **4-Phase Simplification & D1 Optimization (Passkeys/MFA/Android removed, 1 Google link, Edge rate limits, Consolidated sessions, Migration `0018`)** | ✅ **DONE (`refactor/simplify-accounts`)** |
| 5 | Backblaze B2 profile avatars (`accounts/avatars/<userId>`), avatar removal endpoint and D1 `user_avatars` cleanup | ✅ **DONE (`feat/b2-avatars`)** |
| 6 | **Vite + React + TypeScript Frontend Migration (`src/`, `src/styles/`, `public/`, `dist/`, zero UI/logic regressions)** | ✅ **DONE** |

---

## ✅ DONE (Newest First)

### Desktop Sidebar/Header Redesign & Restored Right-Side App Dock (2027-01-02)
- **Restored Right-Side App Dock & Pane (`src/styles/shell.css`, `src/styles/shell-dock.css`, `src/pages/dashboard/ShellTopBar.tsx`, `src/pages/dashboard/shellConfig.ts`):** Re-enabled `--bs-dock: 68px` on desktop (`>= 1024px`) with a grouped pill tray (`.bs-dock-tray`), active app ring + toggle-to-close, bundled `ICON_PATHS` fallback icons, and a floating rounded `.bs-pane` app preview drawer.
- **Floating Tonal Canvas Desktop Shell (`src/styles/shell.css`, `src/styles/shell-dock.css`, `src/styles/shell-content.css`):** Unified the sidebar, header, and dock inside one seamless borderless `--bs-subcard-low` frame around a floating rounded `#dash-root` (`border-radius: 28px`) content canvas, centered the **Search Bansify Account** pill with `Ctrl K` badge (and matching floating search dropdown), removed rigid crosshair borders and duplicate desktop hamburger/title/avatar controls, and tuned tablet/mobile breakpoints cleanly.

### Google Status Cookie Fix & File-Size Headroom Splits (2027-01-02)
- **Preserve Rotated/Healed Cookies (`cloudflare-worker/src/google-signin.ts`, `tests/google-multiple-accounts.test.mjs`):** Attached `activeSlots.cookiesToSet` (`Set-Cookie` headers) to `GET /auth/google/status` responses so silently rotated slot tokens or healed `bansify_accounts` cookies are never dropped, with a dedicated regression test.
- **Modular 500-Line Headroom Splits:** Split `public/widget/account-menu-styles.js` (`account-menu-styles-actions.js`), `public/widget/account-menu.js` (`account-menu-element.js`), `cloudflare-worker/src/routes/auth-switch.ts` (`auth-switch-slot.ts`), and `src/pages/DashboardPage.tsx` (`DashboardChromeStates.tsx`) with identical exports, DOM, API contracts, and CSS cascade order.
- **Accurate Deployment Checklist (`TASK.md`):** Removed the stale note to add `B2_ENDPOINT` / `B2_REGION` (already set in `cloudflare-worker/wrangler.toml`) and clarified the remaining Cloudflare secret checks and App Links follow-up.

### Google Sign-In Chooser Grouping, Circular Avatars & 5-Account Limit UI (2027-01-02)
- **Browser Session Metadata (`cloudflare-worker/src/google-signin.ts`):** Updated `GET /auth/google/status` to return `avatar_url` alongside `signed_in` and `authuser` (derived from `inspectBrowserAccounts` against the caller's own cookies) while keeping explicit account selection required on `POST /auth/google/finish`.
- **Grouped Profile Cards (`src/pages/google/GoogleChooserContent.tsx`, `src/pages/GoogleAuthPage.tsx`, `src/styles/auth.css`):** Split linked accounts into **Signed in** (`Signed in on this browser`) and **Not signed in** (`Tap to continue`) sections, rendered 44px circular avatars with `avatar_url` photo + monogram fallback, and added chevron affordances and subtle accent styling for signed-in cards.
- **Disabled Add New Account Limit State:** Kept `#google-add-new` visible at the 5-account Google limit (`!canCreate`), disabled the button (`disabled`, `aria-disabled="true"`), and displayed the `#google-limit-note` explaining that a maximum of 5 Bansify Accounts can be linked to one Google account.
- **Tests (`tests/google-multiple-accounts.test.mjs`):** Added backend coverage for `avatar_url`, `signed_in`, and `authuser` across signed-in vs. fresh browsers plus source assertions for the grouped chooser, circular avatar CSS, and disabled limit note.

### Dead Assets, Obsolete Docs & Unused CSS Cleanup (2027-01-02)
- **Removed `public/assets/aistudio/` (6 files, ~870 KB):** Deleted unreferenced mockup HTML files and screenshots so they are no longer deployed with Cloudflare Pages builds, and removed the obsolete `aistudio` skip from `tests/security-request-policy.test.mjs`.
- **Removed Obsolete Docs & Legacy Scripts (20 files):** Deleted `docs/PASSKEYS.md`, `docs/AUTHENTICATOR_MFA.md`, `docs/AVATARS_R2.md`, `docs/SARVAM_MASTER_ECOSYSTEM_PLAN.md`, all 14 dated `docs/*_PROMPT.md` handoff prompts, `tools/bundle-css.js`, and `tools/dev-server.js`; cleaned dangling links across `docs/README.md`, `README.md`, `tools/README.md`, and active docs.
- **Removed Dead CSS & Stale Copy:** Deleted unused `#passkey-error`, `.mfa-qr`, `#mfa-recovery-list`, `#btn-mfa-settings`, and `#btn-passkey-settings` selectors from `src/styles/me.css` and `src/styles/shell-content.css`, and updated `public/manifest.json` description to drop removed passkeys/2-Step Verification claims.

### Circular Profile Avatars & Account Menu Sign-Out Redesign (2027-01-02)
- **Circular Profile Photos (`src/styles/shell-content.css`):** Replaced the scallop mask on the Overview/Home hero avatar (`.dash-header .avatar`) and enforced circular clipping on `#pi-photo.avatar.lg`, keeping the decorative scallop shape strictly for non-avatar UI icons and badges.
- **Redesigned Shared Account Menu (`public/widget/account-menu-template.js`, `account-menu.js`, `account-menu-signout.js`, `account-menu-styles.js`):** Elevated the selected account in a compact single-row `.gw-active-card`, removed the big **Manage your Bansify Account** banner, `"Active"` pills, and inline sign-out buttons, placed a pixel-aligned circular **Settings gear icon** (`data-gw-manage-slot`) beside every account (linking straight to `/u/<authuser>/me` or switching in-place inside Accounts), grouped secondary accounts under **Switch account**, placed **Add account** and **Sign out** side-by-side in a clean rounded action bar, and kept the select-then-sign-out view (checkbox selection, Select all / Clear selection, Cancel, and confirmation).
- **Focus, Sign-Out Hardening & Dashboard Hygiene (`account-menu-signout.js`, `useAccountSwitch.ts`, `DashboardDialogs.tsx`, `DashboardPage.tsx`):** Added Tab focus trap and trigger focus restore on menu close, switched sign-out checkboxes to in-place DOM updates to preserve keyboard focus, added `onSignOutAccounts` + partial API failure error recovery (no silent reload), removed dead `onEditAvatar`, extracted `DashboardDialogs.tsx` to keep `DashboardPage.tsx` well under 500 lines, and synced `HANDOVER.md`, `README.md`, `docs/SSO_TRUST_AND_OAUTH.md`, and `docs/GOOGLE_SIGN_IN.md` to the permanent 10-account (`a`..`j`, `/u/0..9`) limit.
- **Tests (`tests/universal-account-menu-ui.test.mjs`, `tests/universal-account-widget.test.mjs`):** Updated widget UI/integration assertions for the new active-card hierarchy, select-then-sign-out controls, `onSignOutAccounts`, partial sign-out failure recovery, and circular Overview hero avatar CSS.

### Permanent 10-Account Browser Login Limit (`a`..`j`, `/u/0..9`) (2027-01-02)
- Increased `ACCOUNT_SLOTS` (`cloudflare-worker/src/types.ts`), `MAX_ACCOUNTS` (`src/lib/accounts.ts`), and `MAX_BROWSER_ACCOUNTS` (`public/widget/account-menu-template.js`) from **5 (`a`..`e`, `/u/0..4`)** to **10 (`a`..`j`, `/u/0..9`)**, keeping `MAX_ACCOUNTS_PER_GOOGLE = 5` unchanged (allowing up to 10 signed-in Bansify accounts across 2 Google logins).
- Updated multi-account/Google security tests (`tests/multi-account-security.test.mjs`, `tests/google-signin-security.test.mjs`, `tests/google-multiple-accounts.test.mjs`, `tests/security-release-readiness.test.mjs`) and all authoritative documentation (`AGENTS.md`, `README.md`, `docs/*`).

### Plus Ring, Verified Blue Tick & Circular Account Menu Avatars (2027-01-02)
- **Shared Widget (`public/widget/account-menu-styles.js`, `account-menu-plus.js`):** Removed the scallop mask on `.gw-sheet .gw-avatar` so profile photos stay circular inside the rotating Plus ring across all Bansify apps, removed the 2px border offset on `.gw-trigger.has-plus-ring` for concentric ring symmetry, tightened `.gw-acct-name` truncation next to the badge, and upgraded `VERIFIED_TICK_SVG` with geometric precision and a crisp rounded-stroke white checkmark.
- **Dashboard & Dev Preview (`VerifiedTick.tsx`, `components.css`, `shell-dock.css`, `shell.css`, `entitlements.ts`, `DashboardPage.tsx`):** Matched `VerifiedTick` to the widget badge, kept sidebar/dock avatars circular, prevented `.bs-mobile-avatar` from clipping the Plus ring, and enabled the Plus ring and verified badge strictly for the `test` user on non-production dev hosts so it can be previewed cleanly without affecting production entitlements.

### Browser Encryption Sync PIN — Account-Level Vault Cutover (2026-12-28)
- **D1 Migration (`migrations/0020_sync_key_vault.sql`):** Added idempotent `sync_key_vault` and `sync_key_audit_log` tables (with `(user_id, created_at DESC)` index) to Accounts D1 and fresh bootstrap (`cloudflare-worker/src/db.ts`, `server.js`).
- **Backend Endpoints (`cloudflare-worker/src/routes/sync-key.ts`, `cloudflare-worker/src/sync-key-security.ts`):** Mounted `/api/sync/key/status`, `/params`, `PUT /api/sync/key`, `/unlock`, `/change`, and `DELETE /api/sync/key` supporting both OAuth Bearer tokens (with non-browser CSRF exemption) and first-party Accounts session cookies, CORS exposing `Retry-After` and allowing `PUT`/`X-Confirm-Vault-Wipe`, atomic SQL attempt reservation (5→15m, 8→1h, 10→permanent lock) with salt suppression while locked, `SYNC_PIN_PEPPER` v2 HMAC verification with missing-pepper `503` and silent `v1→v2` upgrade, 4 KB body cap, KDF/token validation, hashed-IP audit logging, and edge-cache rate limits (15/min per user & IP, 3 deletes/10min per user).
- **UI & Tests (`src/lib/syncPinApi.ts`, `SyncPinDialogs.tsx`, `tests/sync-key-vault.test.mjs`):** Cut over the Encryption Sync PIN UI to same-origin `/api/sync/key/*`, updated **Forgot / Reset Vault** to run the 2-step reset (account-level key wipe + best-effort Browser vault wipe with clear fallback notice), added `WeakMap`-cached `ensureSyncKeySchema(db)` auto-bootstrap so existing D1 databases missing migration `0020` self-heal instead of returning `500`, and added automated tests covering migration idempotency, unmigrated-D1 recovery, Bearer/cookie lifecycle, atomic 5/8/10 lockout + parallel race safety, salt suppression, pepper `v1→v2` upgrade + `503`, KDF validation, wipe confirmation, IP hashing, CORS, and rate limits.

### Whole-repository contract audit: account slot count (2026-12-07)
- Compared the implemented slot constants and account chooser limit against the current README, architecture, simplification, security, and owner-checklist documents.
- Confirmed the implementation supports five active browser accounts (`a`..`e`, `/u/0..4`), not six; corrected the authoritative documents and added a regression test to prevent the mismatch returning.
- Verified targeted regression tests, then rerun the full release gate before reporting results. This is one discovered contract/documentation defect, not a completed audit of every feature or a production verification.

### Vite + React + TypeScript Frontend Migration & Audit (2026-12-17)
- **Full React + TypeScript SPA (`src/`):** Migrated all routes (`/`, `/signin`, `/signup`, `/signin/google`, `/me`, `/u/0..5/*`, `/privacy`, `/terms`, `/verify-recovery`, `/oauth/callback`, and `/authorize` fallback) to modular Vite + React 19 + React Router 7 + TypeScript components preserving 100% identical DOM IDs, ARIA/keyboard semantics, inert step handling, multi-account tab isolation, OAuth PKCE/consent UX, and Google onboarding.
- **Modular Stylesheets & Static Assets (`src/styles/`, `public/`):** Migrated CSS modules to `src/styles/*` preserving exact cascade order via `src/styles/index.css`; moved static assets (`_headers`, `_redirects`, `.well-known/assetlinks.json`, icons, `manifest.json`, `robots.txt`, `sitemap.xml`, `sw.js`, `js/theme-init.js`, `widget/*`) to `public/` and removed legacy `web/`.
- **Deep Contract, Cookie-Rotation, UI & Domain-Agnostic Audit:** Fixed `PhotoEditorDialog.tsx` photo removal to call `DELETE /api/auth/avatar` (and enabled `DELETE` in Worker CORS preflights) so Backblaze B2/R2/D1 blobs and edge cache are properly cleared; preserved `session.newCookies` across OAuth (`/oauth/authorizations`, `/oauth/revoke`), profile/session/avatar (`/auth/sessions*`, `/auth/activity`, `/auth/avatar`, `/auth/export`, `/auth/update-profile`, `/auth/delete-account`), password-change, recovery-change, and Google method endpoints so concurrent expired-access rotations never drop fresh `HttpOnly` cookies; added dashboard modal floating-label CSS in `src/styles/me.css`; fixed the Calendar subdomain typo in `src/lib/apps.ts`; wired `.bs-pane-head` app logo error fallback in `ShellTopBar.tsx`; eliminated double sticky headers by moving `<ShellCardHeader />` inside the scrollable `<main className="me-content">` flow (and scrolling `.me-body` to top on section navigation) while unifying `.bs-top-inner` into a single floating pill containing the menu button, inline settings search, and circular profile avatar; kept Light/Dark theme selection in `SettingsDialog.tsx` via search (`Theme & appearance`) alongside the sidebar switcher; fixed `/auth/bot-config` `credentials: 'same-origin'` + safe JSON parsing and centered themed `.bot-check-dialog` modal styling in `src/lib/botCheck.ts` + `src/styles/components.css`; moved `ShellNavPanel` outside `#dash-root` (`z-index: 10`) so the mobile drawer (`z-index: 60`) paints cleanly above `.bs-drawer-backdrop` (`z-index: 59`) with left-edge swipe support; and removed remaining hardcoded domain literals across UI/legal components via `BANSIFY_CONFIG.APP_DOMAIN`.
- **Instant Navigation & Shimmer Skeletons (`Skeletons.tsx`, `me.css`, `RootSplashPage.tsx`, `DashboardPage.tsx`):** Replaced the blocking brand splash screen with direct React Router transitions (`/` -> `/me` -> `/signin` or active dashboard), paired with compositor-friendly (`transform`-based, reduced-motion aware) shimmer skeletons for the dashboard shell (`DashboardSkeleton`) and async data panels (Home activity, Security overview/devices/activity/apps, People sharing, and Connected apps).
- **Development-Only Local Preview Seed (`server.js`):** Configured `server.js` (`!IS_PROD`, `DEV_MODE !== 'false'`, excluding CI/Cloudflare/custom DB paths) to preserve `SameSite=None; Secure; Partitioned` cookies on AI Studio `GET` requests and ensure a local `test` / `test` account in `.local-d1.sqlite` without touching production Worker or Vite bundle code.
- **Strict Parity, Security & Hygiene (`npm run lint && npm run build && npm test`):** Verified all automated tests passing alongside Cloudflare Worker (`cloudflare-worker/`), cookie contracts (`bansify_sess_a..e`), zero-browser-storage auth boundary, `APP_URL` CSRF protection, Rule #0 pure English, and Rule #8 `<= 500` lines per file across all `.ts`/`.tsx`/`.css`/`.mjs`/`.md` files.

### Backblaze B2 Avatar Storage & D1 Cleanup (2026-12-11)
- **Storage client:** Added zero-dependency `cloudflare-worker/src/b2.ts` (AWS Signature V4 over WebCrypto, path-style URLs) with `b2Configured`, `b2PutObject`, `b2GetObject` and `b2DeleteObject`.
- **Upload (`POST /auth/avatar`):** When B2 is configured, the photo is written to `accounts/avatars/<userId>` and the legacy `user_avatars` row is deleted in the same request, so D1 never keeps a second copy. Without B2 values the existing D1 fallback stays active for local development and tests.
- **Serve (`GET /avatars/:userId`):** Reads through Cloudflare Edge Cache first, then Backblaze B2, then the D1 fallback, keeping `ETag` / `304` behaviour and the immutable cache header for versioned URLs.
- **Removal (`DELETE /auth/avatar`):** New endpoint that deletes the B2 object, clears the D1 row, nulls `profiles.avatar_url`, purges the edge cache entry and logs `avatar_remove`.
- **Account deletion:** `POST /auth/delete-account` now removes the B2 object as well.
- **Migration tooling:** `tools/migrate-avatars-to-b2.mjs` copies D1 avatars to B2, verifies SHA-256 by reading the object back, and only then deletes the migrated rows (`--dry-run` supported).
- **Tests:** `tests/avatars-b2.test.mjs` mocks the B2 HTTP endpoint and covers upload, serve, `304`, removal, account deletion and the D1 fallback.

### 4-Phase Accounts Simplification & D1 Free-Tier Optimization (2026-12-10)
- **Phase 1 - D1 Read/Write Bleed Fix & Documentation:**
  - Documented [`docs/SIMPLIFICATION_PLAN.md`](docs/SIMPLIFICATION_PLAN.md) (R2 avatar plan later superseded by Backblaze B2).
  - Removed cold-start D1 DDL/seed writes in `db.ts` and `native-db.ts`, eliminated duplicate `fetchProfile()` on `GET /auth/me`, added short-TTL `caches.default` identity cache (`edge-cache.ts`), amortized `account_activity` trimming, and fixed external font links on entry HTML.
- **Phase 2 - Passkeys, TOTP MFA, Native Android App & Mobile API Removal:**
  - Deleted Passkeys (`@simplewebauthn/server`), Authenticator TOTP MFA (`otpauth`, `jsqr`, `qrcode-generator`), native `android/`, `.github/workflows/build-twa.yml`, and custom `/api/mobile/*` endpoints while keeping static `/.well-known/assetlinks.json` for `bansifywrap` TWA apps and `/oauth/*` PKCE intact.
  - Shrunk bundled Worker size from `~1,019 KB` down to `~214 KB` (`~135 KB` minified).
- **Phase 3 - Single Google Link, Stateless Cookies, Edge Rate Limiting & Session Consolidation:**
  - Moved auth rate limiting off D1 (`auth_rate_limits`) into `caches.default` + isolate `WeakMap` (`auth-rate-limit.ts`).
  - Replaced `auth_google_*` (8 tables) with direct `users.google_sub`, `users.google_email`, `users.created_passwordless`, stateless signed JWT proof/flow cookies (`google-proofs.ts`), and `used_nonces`. Enforced max **1 connected Google account** per Bansify user.
  - Replaced `verified_recovery_emails` and `recovery_email_changes` with `profiles.recovery_email_verified` + `profiles.recovery_token_jti` and signed verification JWTs (`auth-recovery-change.ts`).
  - Consolidated `auth_refresh_tokens` onto `user_sessions` (`refresh_token_hash`, `prev_token_hash`, `prev_grace_until`, `expires_at`), eliminating 60% of refresh queries and leak rows.
- **Phase 4 - Safe D1 Migration (`0018_simplify_accounts.sql`) & Production Verification:**
  - Exported a pre-migration D1 backup snapshot via Cloudflare D1 Export API and tested [`migrations/0018_simplify_accounts.sql`](migrations/0018_simplify_accounts.sql) cleanly (`tests/migration-0018.test.mjs`).
  - Applied `0018_simplify_accounts.sql` against live `accounts` D1 (`392aacf8-1b43-490a-9519-ced4daf5a40f`), preserving all `59` users, `35` Google links, `31` verified recovery emails, and `98` active refresh sessions while dropping 18 legacy tables (`31 -> 13` tables, `1.12 MB -> 745 KB`).

---

## 🔜 NEXT UP
- Backblaze B2 email attachments in `Bansify/mail` (`mail/attachments/...` and `mail/staging/...` prefixes of the shared bucket).
- Verify Worker secrets in Cloudflare (`B2_KEY_ID`, `B2_APPLICATION_KEY`, `TURNSTILE_SECRET_KEY` + public `TURNSTILE_SITE_KEY`, and recommended `SYNC_PIN_PEPPER`); `B2_ENDPOINT` and `B2_REGION` are already configured in `cloudflare-worker/wrangler.toml`.
- Disable `OAUTH_CUSTOM_SCHEMES` in `cloudflare-worker/wrangler.toml` after verified HTTPS App Links ship, and run live mobile/desktop browser QA with real Google OAuth (`tools/test-google-browser.mjs` & `tools/auth-keyboard-checks.mjs`).
