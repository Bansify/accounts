-- Migration 19: approve Bansify Notes as a first-party OAuth client, and accept
-- the shipped Drive Android callback.
--
-- Why: notes.<domain> signs in with client_id = 'gothwad-notes'. The row existed
-- in `ecosystem_apps` from the core seed, but it was never registered as
-- first-party and carried no scopes, so /oauth/authorize answered 400
-- unauthorized_client. Drive's Android app ships as com.bansify.drive, but only
-- com.gothwad.drive was listed, so the app could not complete a sign-in.
--
-- Idempotent: safe to run twice. No PRAGMA statements. Existing redirect URIs are
-- merged, never replaced, so an operator's own additions survive.

INSERT INTO ecosystem_apps
  (id, client_id, name, description, icon, first_party, android_package, redirect_uris, allowed_scopes, is_verified, is_core, active)
VALUES (
  'gothwad-notes',
  'gothwad-notes',
  'Bansify Notes',
  'Notes and lists, synced',
  'file-text',
  1,
  'com.bansify.notes',
  '["https://notes.bansify.com/oauth/callback","https://notes.bansify.com/auth/callback","com.bansify.notes:/oauth/callback"]',
  '["profile","email","offline_access","notes"]',
  1,
  1,
  1
)
ON CONFLICT(id) DO UPDATE SET
  first_party = 1,
  active = 1,
  is_verified = 1,
  android_package = excluded.android_package,
  allowed_scopes = excluded.allowed_scopes,
  redirect_uris = (
    SELECT json_group_array(value) FROM (
      SELECT value FROM json_each(CASE WHEN json_valid(ecosystem_apps.redirect_uris) THEN ecosystem_apps.redirect_uris ELSE '[]' END)
      UNION
      SELECT value FROM json_each(excluded.redirect_uris)
    )
  );

-- Drive: keep every existing callback and add the com.bansify.drive scheme.
UPDATE ecosystem_apps
SET redirect_uris = (
  SELECT json_group_array(value) FROM (
    SELECT value FROM json_each(CASE WHEN json_valid(redirect_uris) THEN redirect_uris ELSE '[]' END)
    UNION
    SELECT value FROM json_each('["com.bansify.drive:/oauth/callback"]')
  )
)
WHERE id = 'gothwad-drive';

INSERT OR IGNORE INTO auth_schema_versions (version) VALUES ('19_notes_and_drive_callbacks');
