# 🗄️ `sql/` — Cloudflare D1 Database Schema & Migrations

> **Current policy:** OAuth is first-party-only with active/scope approval, exact
> redirects and public S256. Existing databases require migration 14 before this
> Worker; production Turnstile keys and routing must be configured before release.
> [Native contract and migration order](../docs/NATIVE_ACCOUNTS.md) supersede older setup/
> client-registration guidance below. No self-service registration or APK secrets.


All database tables live inside the dedicated **Cloudflare D1** database (`accounts`).
- **Automatic Bootstrap:** The Cloudflare Worker automatically executes idempotent schema setup (`ensureSchema()`) on cold start, so an empty database initializes cleanly with zero manual intervention.
- **Manual Console Inspection & Re-Run:** Every SQL file in this folder uses `IF NOT EXISTS` / `ON CONFLICT DO UPDATE` so you can paste or execute them anytime in **Cloudflare Dashboard → Workers & Pages → D1 → `accounts` → Console**.

---

## 📁 Numbered SQL Files (Order: `00` → `13`)

| # | File | Purpose |
|---|------|---------|
| 0 | `00_d1_console_bootstrap.sql` | Consolidated schema bootstrap (13 tables, zero `PRAGMA` statements) |
| 1 | `01_core_schema.sql` | `users` (including single `google_sub` link, `password_changed_at`), `profiles` (`recovery_email_verified`, `recovery_token_jti`), `user_sessions` (consolidated refresh hash + grace rotation), `used_nonces`, `password_reset_tokens`, `ecosystem_apps`, `app_authorizations`, `oauth_auth_codes`, `oauth_refresh_tokens` |
| 2 | `02_account_activity.sql` | `account_activity` (auto-trimmed to latest 100 entries per user) |
| 3 | `03_avatars_storage.sql` | `user_avatars` (256x256 photo storage in D1 + Edge CDN cache; R2 guide in `docs/AVATARS_R2.md`) |
| 10 | `10_oauth_credential_bindings.sql` | OAuth credential snapshots and revocation bindings |
| 14–18 | `migrations/0014..0018` | First-party OAuth clients (`0014`–`0017`) and schema simplification/drop cleanup (`0018_simplify_accounts.sql`) |

SQL 12 runs after core tables and SQL 11. It retains all legacy identity rows and
copies their metadata to `auth_external_account_links`. A schema-version marker
prevents repeat imports/legacy scans. Stop old Worker writes and release matching
frontend/backend together; Worker-only rollback to legacy writes is unsupported.
SQL 13 then imports SQL 12 methods/origins once into the current Google method
tables, retaining stable imported IDs on repeat execution. Old temporary security
proofs require fresh verification; existing accounts/sessions remain. Current code
uses only the new method/origin tables. Stop old writes and coordinate the release.
See [Google setup](../docs/GOOGLE_SIGN_IN.md) before an authorized production migration.

> Generate exact OAuth callback SQL for any configured `APP_DOMAIN`:
> ```bash
> node tools/generate-store-oauth-sql.mjs
> ```

---

## 🧠 Core Database Invariants (Never Violate These!)

1. **100% Pure Username-Only (`Rule #2`):** Neither `users` nor `profiles` ever stores an `email` column. The user's primary address is always derived dynamically at runtime as `username + "@" + APP_DOMAIN`. Changing domains requires **0 SQL migrations**.
2. **Zero Raw Secrets in DB:**
   - Passwords = `pbkdf2_sha256$100000$<salt>$<hash>`
   - Session Refresh Tokens = `SHA-256(token)`
   - Password Reset Tokens = `SHA-256(token)` (15-minute expiry, single-use)
   - OAuth Refresh Tokens = `SHA-256(token)`
   - Confidential Client Secrets = `SHA-256(secret)`
3. **Zero Direct Browser DB Access:** Browsers can never connect to Cloudflare D1 directly — `env.DB` is bound privately inside the Cloudflare Worker runtime only.
