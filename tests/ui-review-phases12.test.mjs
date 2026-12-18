/** Approved phase 1-2 regressions: truthful summaries, exact search and URL/reading context. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeRecommendations, storageSummary } from '../src/lib/homeSummary.ts';
import { SETTINGS_INDEX, findSettings } from '../src/lib/searchIndex.ts';
import { cropRectangle } from '../src/lib/photoCrop.ts';
import { formatProfileBirthday } from '../src/lib/profileDate.ts';
import { syncMeBrowserUrl } from '../src/lib/authuser.ts';

function readDashboardTsxSource() {
  const dir = 'src/pages/dashboard';
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => readFileSync(join(dir, f), 'utf8'));
  files.push(readFileSync('src/pages/DashboardPage.tsx', 'utf8'));
  return files.join('\n');
}

test('Home suggestions are actionable, optional and never treat passwordless or missing profile data as insecure', () => {
  const items = homeRecommendations({ has_password: false, google_linked: true });
  assert.equal(items.length, 1);
  assert.equal(items[0].dialog, 'recovery');
  assert.doesNotMatch(JSON.stringify(items), /birthday|gender|password|score|looks secure/i);
  assert.equal(homeRecommendations({ recovery_email: 'review@example.test', recovery_email_verified: true }).length, 0);
  assert.match(homeRecommendations({ recovery_email: 'review@example.test' })[0].detail, /not confirmed/);
});

test('storage starts at exactly zero, preserves fractional usage and does not fabricate missing quotas', () => {
  assert.deepEqual(storageSummary({ storage_used_bytes: 0, storage_limit_bytes: 100 }), { used: 0, limit: 100, percent: 0 });
  assert.equal(storageSummary({ storage_used_bytes: 1, storage_limit_bytes: 1000 }).percent, 0.1);
  assert.equal(storageSummary({ storage_used_bytes: 200, storage_limit_bytes: 100 }).percent, 100);
  for (const invalid of [null, undefined, -1, 'invalid', Infinity]) {
    const result = storageSummary({ storage_used_bytes: invalid, storage_limit_bytes: invalid });
    assert.equal(result.used, null); assert.equal(result.limit, null); assert.equal(result.percent, 0);
  }
  assert.equal(storageSummary({ storage_used_bytes: 0, storage_limit_bytes: 0 }).limit, null);
});

test('settings synonyms lead to real exact controls without adding unsupported settings', () => {
  for (const [query, target] of [['sessions', 'device-list'], ['quota', 'dp-storage-card'], ['download export', 'btn-export'], ['mailbox', 'pi-email']]) {
    assert.equal(findSettings(query)[0]?.target, target, query);
  }
  assert.equal(findSettings('birthday')[0].dialog, 'dob');
  assert.equal(findSettings('avatar')[0].dialog, 'photo');
  assert.equal(findSettings('gmail')[0].action, 'google');
  assert.deepEqual(findSettings(''), []); assert.deepEqual(findSettings('nonexistent-setting'), []);
  const dashSource = readDashboardTsxSource();
  for (const item of SETTINGS_INDEX) {
    if (item.target) assert.ok(dashSource.includes(`id="${item.target}"`), `${item.title}: missing exact target`);
    assert.ok(dashSource.includes(`id="section-${item.section}"`), `missing section-${item.section}`);
  }
});

test('photo framing remains within landscape/portrait/square inputs at every zoom and offset', () => {
  assert.deepEqual(cropRectangle(540, 240), { x: 150, y: 0, side: 240 });
  assert.deepEqual(cropRectangle(240, 540), { x: 0, y: 150, side: 240 });
  for (const [width, height] of [[540, 240], [240, 540], [256, 256]]) {
    for (const zoom of [0, 1, 2, 3, 8]) for (const x of [-200, -100, 0, 100, 200]) for (const y of [-200, 0, 200]) {
      const crop = cropRectangle(width, height, zoom, x, y);
      assert.ok(crop.x >= 0 && crop.y >= 0 && crop.side > 0);
      assert.ok(crop.x + crop.side <= width + 0.001 && crop.y + crop.side <= height + 0.001);
    }
  }
});

test('birthday display uses a named month and UTC, with missing/invalid dates kept distinct', () => {
  assert.equal(formatProfileBirthday(null), 'Not set');
  assert.equal(formatProfileBirthday('2000-02-31'), 'Not available');
  assert.equal(formatProfileBirthday('2000-02-29'), 'February 29, 2000');
  assert.equal(formatProfileBirthday('2000-01-01'), 'January 1, 2000');
});

test('account URL synchronization retains unrelated query/hash/history state and updates an explicit selector', t => {
  const oldLocation = globalThis.location, oldHistory = globalThis.history;
  t.after(() => { globalThis.location = oldLocation; globalThis.history = oldHistory; });
  let target;
  globalThis.location = new URL('https://accounts.example.test/u/0/me?review=history&authuser=0#security');
  globalThis.history = { state: { sectionKey: 'previous', sectionScroll: 300 }, pushState(state, _, url) { this.state = state; target = url; } };
  syncMeBrowserUrl(2, { push: true });
  assert.equal(target, '/u/2/me?review=history&authuser=2#security');
  assert.equal(history.state.sectionScroll, 300);
  assert.equal(history.state.authuser, 2);
});

test('dashboard navigation preserves query, hash history, aria-current, and target scrolling', () => {
  const dashboard = readFileSync('src/pages/DashboardPage.tsx', 'utf8');
  const shellPanel = readFileSync('src/pages/dashboard/ShellPanel.tsx', 'utf8');
  const shellTopBar = readFileSync('src/pages/dashboard/ShellTopBar.tsx', 'utf8');
  const settingsDialog = readFileSync('src/pages/dashboard/SettingsDialog.tsx', 'utf8');
  const shellConfig = readFileSync('src/pages/dashboard/shellConfig.ts', 'utf8');
  const shell = shellTopBar + shellPanel;
  assert.match(dashboard, /history\.pushState\(history\.state, '', url\.pathname \+ url\.search \+ url\.hash\)/);
  assert.match(dashboard, /popstate/);
  assert.match(dashboard, /hashchange/);
  assert.match(dashboard, /scrollIntoView\(\{ behavior: 'smooth', block: 'center' \}\)/);
  assert.match(shellConfig, /parseHashSection/);
  assert.match(shell, /aria-current=\{/);
  // Mobile drawer must sit outside #dash-root (z-index: 10) so .bs-panel (z-index: 60) paints above .bs-drawer-backdrop (z-index: 59)
  const navIdx = dashboard.indexOf('<ShellNavPanel');
  const rootIdx = dashboard.indexOf('<div id="dash-root">');
  const mainContentIdx = dashboard.indexOf('<main className="me-content"');
  const cardHeadIdx = dashboard.indexOf('<ShellCardHeader');
  assert.ok(navIdx > 0 && rootIdx > navIdx, 'ShellNavPanel must mount outside #dash-root');
  assert.ok(cardHeadIdx > mainContentIdx && mainContentIdx > rootIdx, 'ShellCardHeader must scroll inside main.me-content');
  assert.match(shellPanel, /touchstart/);
  assert.match(shellPanel, /bs-mobile-open/);
  assert.match(shellTopBar, /bs-mobile-menu/);
  assert.match(shellTopBar, /bs-search/);
  assert.match(shellTopBar, /bs-mobile-avatar/);
  assert.doesNotMatch(shellTopBar, /bs-tabbar|btn-top-settings/);
  assert.match(settingsDialog, /settings-theme-light/);
  assert.match(settingsDialog, /settings-theme-dark/);
});

test('profile copy is accurate about optional data, mailbox uncertainty and unsupported sharing controls', () => {
  const personal = readFileSync('src/pages/dashboard/PersonalTab.tsx', 'utf8');
  assert.match(personal, /no\s+public\/private sharing switch/);
  assert.match(personal, /does not confirm that a Mail mailbox has been\s+created/);
  assert.match(personal, /Phone ownership is not verified; SMS recovery is not\s+available/);
  assert.match(personal, /optional-profile/);
  const dialogs = readFileSync('src/pages/dashboard/ProfileDialogs.tsx', 'utf8');
  assert.doesNotMatch(dialogs, /It is kept private|Please select a gender/);
  const photo = readFileSync('src/pages/dashboard/PhotoEditorDialog.tsx', 'utf8');
  assert.match(photo, /up to 8 MB/); assert.match(photo, /under 2 MB/); assert.match(photo, /Save photo/);
});
