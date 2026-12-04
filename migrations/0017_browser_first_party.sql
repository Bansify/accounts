-- Migration 17: register Bansify Browser as a first-party OAuth client.
--
-- com.bansify.browser signs in through accounts.bansify.com inside its own browser
-- window, then exchanges the one-time code for tokens. The browser sync worker accepts
-- an access token only when Accounts reports client_id = 'browser', so this row is what
-- makes the sync API trust the token at all.
--
-- Scopes stay at profile/email/offline_access: bookmarks, open tabs and encrypted
-- credentials are the browser's own data, so no account-wide scope is needed. History is
-- never synced by design.
--
-- android_cert_sha256 is not seeded here: the release keystore SHA-256 is added from the
-- dashboard once the Play build is signed, so a debug build cannot impersonate it.

INSERT INTO ecosystem_apps
  (id, client_id, name, description, icon, first_party, android_package, redirect_uris, allowed_scopes, is_verified, is_core, active)
VALUES (
  'browser',
  'browser',
  'Bansify Browser',
  'Sync bookmarks, open tabs and passwords across devices',
  'globe',
  1,
  'com.bansify.browser',
  '["https://browser.bansify.com/oauth/callback","com.bansify.browser:/oauth/callback"]',
  '["profile","email","offline_access"]',
  1,
  1,
  1
)
ON CONFLICT(id) DO UPDATE SET
  first_party     = 1,
  client_id       = excluded.client_id,
  name            = excluded.name,
  description     = excluded.description,
  icon            = excluded.icon,
  android_package = excluded.android_package,
  redirect_uris   = excluded.redirect_uris,
  allowed_scopes  = excluded.allowed_scopes,
  is_verified     = 1,
  is_core         = 1,
  active          = 1;
