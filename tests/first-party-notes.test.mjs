/**
 * Bug 1.2 — Bansify Notes must be an approved first-party OAuth client, and the
 * shipped Drive Android callback (com.bansify.drive) must be accepted.
 *
 * Before the fix, `gothwad-notes` existed only as a core catalogue row:
 * first_party = 0 with empty scopes, so /oauth/authorize answered
 * 400 unauthorized_client. Drive listed only com.gothwad.drive, so the Android
 * app could not finish a sign-in.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLocalD1 } from '../tools/local-d1.mjs';
import { officialClients } from '../cloudflare-worker/src/first-party.ts';

const MIGRATION = 'migrations/0019_approve_notes_and_drive_callbacks.sql';

async function seededDb() {
  const db = createLocalD1(':memory:');
  await db.exec(readFileSync('sql/01_core_schema.sql', 'utf8'));
  // 0014 touches oauth_credential_bindings, which the core schema does not create.
  await db.exec(readFileSync('sql/10_oauth_credential_bindings.sql', 'utf8'));
  await db.exec(readFileSync('migrations/0014_first_party_native.sql', 'utf8'));
  return db;
}

test('officialClients registers Notes with the notes scope and both Drive schemes', () => {
  const clients = officialClients('bansify.com');
  const notes = clients.find((app) => app.id === 'gothwad-notes');
  assert.ok(notes, 'gothwad-notes is missing from officialClients');
  assert.equal(notes.package, 'com.bansify.notes');
  assert.ok(notes.scopes.includes('notes'), 'the notes scope is required by notes/src/services/oauth.ts');
  assert.ok(notes.redirects.includes('https://notes.bansify.com/oauth/callback'));
  assert.ok(notes.redirects.includes('https://notes.bansify.com/auth/callback'));
  assert.ok(notes.redirects.includes('com.bansify.notes:/oauth/callback'));

  const drive = clients.find((app) => app.id === 'gothwad-drive');
  assert.ok(drive, 'gothwad-drive is missing from officialClients');
  assert.ok(drive.redirects.includes('com.gothwad.drive:/oauth/callback'), 'the legacy scheme must stay');
  assert.ok(drive.redirects.includes('com.bansify.drive:/oauth/callback'), 'the shipped app uses com.bansify.drive');
});

test('migration 0019 approves Notes and keeps every existing callback', async () => {
  const db = await seededDb();
  try {
    // 0014 now seeds Notes as first-party, so rewind the row to the state an
    // already-migrated database is in before 0019 runs.
    await db.prepare(
      "UPDATE ecosystem_apps SET first_party = 0, active = 0, is_verified = 0, allowed_scopes = '[]', redirect_uris = '[\"https://notes.bansify.com/oauth/callback\"]' WHERE id = 'gothwad-notes'",
    ).run();
    const before = await db.prepare("SELECT * FROM ecosystem_apps WHERE id = 'gothwad-notes'").first();
    assert.equal(before.first_party, 0, 'the pre-0019 row is unapproved');

    await db.exec(readFileSync(MIGRATION, 'utf8'));

    const notes = await db.prepare("SELECT * FROM ecosystem_apps WHERE id = 'gothwad-notes'").first();
    assert.equal(notes.first_party, 1);
    assert.equal(notes.active, 1);
    assert.equal(notes.is_verified, 1);
    assert.equal(notes.android_package, 'com.bansify.notes');
    assert.equal(notes.client_id, 'gothwad-notes', 'the live client_id must never change');
    const scopes = JSON.parse(notes.allowed_scopes);
    assert.deepEqual(scopes.sort(), ['email', 'notes', 'offline_access', 'profile']);
    const notesRedirects = JSON.parse(notes.redirect_uris);
    assert.ok(notesRedirects.includes('https://notes.bansify.com/oauth/callback'));

    const drive = await db.prepare("SELECT * FROM ecosystem_apps WHERE id = 'gothwad-drive'").first();
    const driveRedirects = JSON.parse(drive.redirect_uris);
    assert.ok(driveRedirects.includes('com.bansify.drive:/oauth/callback'));
    assert.ok(driveRedirects.includes('com.gothwad.drive:/oauth/callback'), 'an existing callback was lost');
    assert.ok(driveRedirects.includes('https://drive.bansify.com/oauth/callback'));
  } finally {
    db.close();
  }
});

test('migration 0019 is idempotent: a second run adds no duplicates', async () => {
  const db = await seededDb();
  try {
    const sql = readFileSync(MIGRATION, 'utf8');
    await db.exec(sql);
    const firstNotes = await db.prepare("SELECT redirect_uris, allowed_scopes FROM ecosystem_apps WHERE id = 'gothwad-notes'").first();
    const firstDrive = await db.prepare("SELECT redirect_uris FROM ecosystem_apps WHERE id = 'gothwad-drive'").first();

    await db.exec(sql);

    const secondNotes = await db.prepare("SELECT redirect_uris, allowed_scopes FROM ecosystem_apps WHERE id = 'gothwad-notes'").first();
    const secondDrive = await db.prepare("SELECT redirect_uris FROM ecosystem_apps WHERE id = 'gothwad-drive'").first();

    assert.equal(secondNotes.redirect_uris, firstNotes.redirect_uris, 'redirect URIs were duplicated');
    assert.equal(secondNotes.allowed_scopes, firstNotes.allowed_scopes);
    assert.equal(secondDrive.redirect_uris, firstDrive.redirect_uris, 'drive callbacks were duplicated');
    assert.equal(new Set(JSON.parse(secondDrive.redirect_uris)).size, JSON.parse(secondDrive.redirect_uris).length);
    assert.equal(new Set(JSON.parse(secondNotes.redirect_uris)).size, JSON.parse(secondNotes.redirect_uris).length);

    const version = await db
      .prepare("SELECT COUNT(*) AS n FROM auth_schema_versions WHERE version = '19_notes_and_drive_callbacks'")
      .first();
    assert.equal(Number(version.n), 1);
  } finally {
    db.close();
  }
});
