# Accounts Documentation

Use one source per responsibility. [TASK.md](../TASK.md) records changes;
[HANDOVER.md](../HANDOVER.md) describes the working tree and [PLAN.md](../PLAN.md)
tracks next work. Historical test counts and dated audits are not current release evidence.

## Setup and implementation

| Document | Purpose |
|---|---|
| [Setup](SETUP.md) | Pages, Worker, dedicated D1 and private configuration |
| [Architecture](ARCHITECTURE.md) | Runtime modules, identity and cookie contracts |
| [Simplification plan](SIMPLIFICATION_PLAN.md) | 4-phase D1 optimization & architecture simplification plan |
| [Google sign-in](GOOGLE_SIGN_IN.md) | Passwordless onboarding, explicit single linking, setup and limitations |
| [Session startup](SESSION_STARTUP_PERFORMANCE.md) | Identity/bootstrap performance and remaining verification |
| [Entry performance](AUTH_ENTRY_PERFORMANCE.md) | Entry bundles, fonts and local measurement limits |
| [Worker troubleshooting](WORKER_BUILD_TROUBLESHOOTING.md) | Diagnose Worker builds separately from Pages |
| [SQL guide](../sql/README.md) | Additive migrations and bootstrap |
| [Local tools](../tools/README.md) | Build, browser QA and development servers |

## Security and app integration

| Document | Purpose |
|---|---|
| [Owner checklist](SECURITY_OWNER_CHECKLIST.md) | Single operational approval/checklist |
| [Release readiness](SECURITY_RELEASE_READINESS.md) | Local gates, incident/restore work and production limits |
| [Security findings](ACCOUNTS_SECURITY_HARDENING.md) | Threat findings and implementation decisions |
| [SSO trust](SSO_TRUST_AND_OAUTH.md) | Shared-cookie trust, origins and token boundaries |
| [OAuth](OAUTH.md) | Consumer integration and PKCE contracts |
| [Mail contract](MAIL_INTERNAL.md) | Worker URLs, cookie forwarding and internal lookup |
| [Store OAuth](STORE_OAUTH.md) | Web/Android callbacks and registration |
| [First-party native OAuth](NATIVE_ACCOUNTS.md) | Migration 14, native API contract, bot controls and release keys |
| [Drive startup audit](DRIVE_STARTUP_AUDIT.md) | Dated Drive startup audit reference |
| [Archived session history](TASK_HISTORY.md) | Archived completed session logs |

Obsolete removed-feature docs (`PASSKEYS.md`, `AUTHENTICATOR_MFA.md`, `AVATARS_R2.md`, `SARVAM_MASTER_ECOSYSTEM_PLAN.md`) and dated cross-app prompt files (`*_PROMPT.md`) have been removed to keep the repository lean.
