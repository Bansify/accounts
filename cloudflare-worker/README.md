# Bansify Accounts Worker (Modular Cloudflare Native Auth + D1)

> **Zero Supabase · Zero Third-Party Auth · Multi-Account Subdomain SSO (`a`..`j`, `/u/0..9`) · `<= 500` Lines Per Module**
> Overview: [README.md](../README.md) · Architecture: [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) · Setup: [docs/SETUP.md](../docs/SETUP.md)

Central Identity, Multi-Account Session, Sync Key Vault & OAuth 2.0 server for the Bansify Ecosystem, organized into modular TypeScript files (`<= 500` lines each, zero runtime NPM dependencies).

## Bindings & Secrets Summary

| Name | Type | Required? | Purpose |
|------|------|-----------|---------|
| `DB` | **D1 Database** (`accounts`) | Yes | Users, profiles, sessions, avatars fallback, Sync PIN vault, OAuth clients/codes/tokens |
| `B2_BUCKET` / `B2_ENDPOINT` / `B2_REGION` | **Variables** | Optional (B2 avatars) | Backblaze B2 shared bucket settings (`accounts/avatars/<userId>`) |
| `B2_KEY_ID` / `B2_APPLICATION_KEY` | **Secrets** | Optional (B2 avatars) | Backblaze B2 S3-compatible credentials (falls back to D1 `user_avatars` if absent) |
| `JWT_SECRET` | **Secret** | Yes | Signs HS256 `session` & `oauth_access` JWTs + multi-account cookies |
| `MAIL_INTERNAL_TOKEN` | **Secret** | For Mail | Shared secret matching Mail Worker's `ACCOUNTS_INTERNAL_TOKEN` |
| `SYNC_PIN_PEPPER` | **Secret** | Recommended | Server-side HMAC pepper for Encryption Sync PIN verifier v2 |
| `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | **Var / Secret** | Production | Bot protection for sign-in, signup, and OAuth chains |
| `RESEND_API_KEY` | **Secret** | Optional | Sends password recovery and security alert emails via Resend |
| `SSO_PROXY_TOKEN` | **Secret** | Optional | Authenticates trusted server-to-server proxy calls; never browser-visible |

## Verification Commands

```bash
npx --yes --package=typescript tsc --noEmit   # Strict TypeScript check
npx wrangler deploy --dry-run                 # Verify Cloudflare Worker production bundle
```

Deployment starts at `src/worker.ts` (default handler only). `src/index.ts` retains library/test exports that must not be exposed as Worker RPC entrypoints. Authenticator MFA and WebAuthn passkeys were removed during the Phase 2 simplification.

From the repository root, `npm run security:check` runs the local release gate without deploying. See [SSO contracts](../docs/SSO_TRUST_AND_OAUTH.md), [release readiness](../docs/SECURITY_RELEASE_READINESS.md), and the [final owner checklist](../docs/SECURITY_OWNER_CHECKLIST.md).
