import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildAccountSheetHtml } from '../public/widget/account-menu.js';
import { ACCOUNT_MENU_CSS } from '../public/widget/account-menu-styles.js';

const samples = Array.from({ length: 6 }, (_, index) => ({
  id: String.fromCharCode(97 + index), authuser: index,
  username: `sample${index}`, firstName: 'Sample', lastName: String(index),
  email: `sample${index}@example.com`,
}));
const options = { accountsWebOrigin: 'https://accounts.example.com' };

for (const count of [1, 3, 6]) {
  test(`${count} accounts place active card on top with per-account settings gear icons and no Manage banner`, () => {
    const html = buildAccountSheetHtml({
      user: samples[0], accounts: samples.slice(0, count), activeId: 'a',
      authuser: 0, collapsed: true, manageMode: true,
    }, options);
    assert.equal((html.match(/class="gw-active-card"/g) || []).length, 1);
    assert.equal((html.match(/class="gw-active-head"/g) || []).length, 1);
    assert.equal((html.match(/class="gw-account-row"/g) || []).length, count - 1);
    assert.equal((html.match(/data-gw-switch=/g) || []).length, count);
    assert.equal((html.match(/data-gw-manage-slot=/g) || []).length, count);
    assert.equal((html.match(/width:46px;height:46px/g) || []).length, 1);
    assert.equal((html.match(/width:38px;height:38px/g) || []).length, count - 1);
    assert.equal((html.match(/aria-current="true"/g) || []).length, 1);
    assert.equal(html.includes('Switch account'), count > 1);
    assert.doesNotMatch(html, /gw-active-manage|Manage your|gw-current-dot|data-gw-signout-slot=|data-gw-action="signout-all"|gw-hero|edit-avatar|toggle-collapse|toggle-manage|Manage accounts/);
    assert.match(html, /<div class="gw-action-bar">[\s\S]*data-gw-action="add-account"[\s\S]*data-gw-action="signout-open"/);
    // Never nest an interactive button or link inside another link.
    assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<(?:button|a)\b/);
  });
}

test('select-then-sign-out mode renders checkboxes, toggle-all, cancel, and disabled confirm until picked', () => {
  const emptyHtml = buildAccountSheetHtml({
    user: samples[0], accounts: samples.slice(0, 3), activeId: 'a',
    authuser: 0, signOutMode: true, selectedSignOutIds: [],
  }, options);
  assert.equal((emptyHtml.match(/data-gw-signout-pick=/g) || []).length, 3);
  assert.match(emptyHtml, /data-gw-action="signout-cancel"/);
  assert.match(emptyHtml, /data-gw-action="signout-toggle-all"[^>]*>Select all</);
  assert.match(emptyHtml, /data-gw-action="signout-confirm" disabled/);

  const selectedAllHtml = buildAccountSheetHtml({
    user: samples[0], accounts: samples.slice(0, 3), activeId: 'a',
    authuser: 0, signOutMode: true, selectedSignOutIds: ['a', 'b', 'c'],
  }, options);
  assert.match(selectedAllHtml, /data-gw-action="signout-toggle-all"[^>]*>Clear selection</);
  assert.match(selectedAllHtml, /Sign out of all accounts \(3\)/);
  assert.doesNotMatch(selectedAllHtml, /data-gw-action="signout-confirm" disabled/);

  const singleHtml = buildAccountSheetHtml({
    user: samples[0], accounts: samples.slice(0, 1), activeId: 'a',
    authuser: 0, signOutMode: true, selectedSignOutIds: ['a'],
  }, options);
  assert.doesNotMatch(singleHtml, /data-gw-action="signout-toggle-all"/);
  assert.match(singleHtml, /Sign out of 1 account/);
});

test('current account appears first and every gear icon preserves its server authuser index', () => {
  const html = buildAccountSheetHtml({
    user: samples[2], accounts: samples.slice(0, 3), activeId: 'c', authuser: 2,
  }, options);
  assert.deepEqual([...html.matchAll(/data-gw-switch="([a-f])" data-gw-authuser="(\d)"/g)]
    .map((match) => [match[1], match[2]]), [['c', '2'], ['a', '0'], ['b', '1']]);
  assert.match(html, /href="https:\/\/accounts\.example\.com\/u\/2\/me"[^>]*data-gw-manage-slot="c"/);
  assert.match(html, /href="https:\/\/accounts\.example\.com\/u\/0\/me"[^>]*data-gw-manage-slot="a"/);
  assert.match(html, /href="https:\/\/accounts\.example\.com\/u\/1\/me"[^>]*data-gw-manage-slot="b"/);
});

test('compact action bar, settings gear icons, and title match the redesigned layout', () => {
  const html = buildAccountSheetHtml({ user: samples[0], accounts: samples }, options);
  assert.match(html, /<h2 class="gw-heading">Bansify Accounts<\/h2>/);
  assert.match(html, /<div class="gw-topbar">[\s\S]*gw-heading[\s\S]*aria-label="Close account menu"/);
  assert.equal((html.match(/class="gw-add-pill"/g) || []).length, 1);
  assert.match(html, /<div class="gw-action-bar">[\s\S]*Add account[\s\S]*Sign out/);
  assert.doesNotMatch(html, /Manage your Bansify Account/);
  assert.doesNotMatch(html, /Google|#4285F4|#34A853|#FBBC05|#EA4335/);
  assert.match(html, /Privacy policy/);
  assert.match(html, /Terms of Service/);
});

test('neutral dark surface, active card, settings gear buttons, and circular Overview avatar are enforced', () => {
  assert.match(ACCOUNT_MENU_CSS, /data-theme="dark"[\s\S]*--gw-surface: #2a2a2a;/);
  assert.doesNotMatch(ACCOUNT_MENU_CSS, /#1b1f26|#282c34|gw-hero|gw-chevron|gw-current-dot|gw-slot-signout|gw-active-manage/);
  for (const pseudo of ['first-child', 'last-child', 'only-child']) {
    assert.ok(ACCOUNT_MENU_CSS.includes(`.gw-account-row:${pseudo}`));
  }
  assert.match(ACCOUNT_MENU_CSS, /\.gw-active-card\s*\{/);
  assert.match(ACCOUNT_MENU_CSS, /\.gw-settings-btn:focus-visible/);
  assert.match(ACCOUNT_MENU_CSS, /\.gw-signout-confirm:focus-visible/);

  const shellContentCss = readFileSync(resolve('src/styles/shell-content.css'), 'utf8');
  const heroAvatarMatch = shellContentCss.match(/body\.bs-shell-on\s+\.dash-header\s+\.avatar\s*\{[^}]*\}/);
  assert.ok(heroAvatarMatch, 'expected Overview hero avatar CSS rule');
  assert.match(heroAvatarMatch[0], /border-radius:\s*9999px/);
  assert.match(heroAvatarMatch[0], /mask:\s*none/);
  assert.doesNotMatch(heroAvatarMatch[0], /--scallop-svg/);
});

test('the fallback single account, custom brand, badges, and escaped labels remain supported', () => {
  const html = buildAccountSheetHtml({
    user: { ...samples[0], firstName: '<script>alert(1)</script>' }, accounts: [], authuser: 0,
  }, { ...options, ecosystemName: 'Example', badges: { sample0: 100 } });
  assert.equal((html.match(/class="gw-active-head"/g) || []).length, 1);
  assert.equal((html.match(/data-gw-manage-slot=/g) || []).length, 1);
  assert.match(html, /Example Accounts/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  const multiHtml = buildAccountSheetHtml({
    user: samples[0], accounts: samples.slice(0, 2), activeId: 'a', authuser: 0,
  }, { ...options, ecosystemName: 'Example', badges: { sample1: 100 } });
  assert.match(multiHtml, /99\+/);
});

test('executeSelectedSignOut routes onSignOutAccounts and reports partial API failures without closing', async () => {
  const { executeSelectedSignOut } = await import('../public/widget/account-menu-signout.js');

  let hookedIds = null;
  let closed = false;
  await executeSelectedSignOut({
    chosen: [samples[0], samples[1]],
    totalCount: 3,
    accounts: samples.slice(0, 3),
    opts: {
      ...options,
      onSignOutAccounts: (ids) => { hookedIds = ids; },
    },
    callApi: async () => ({ ok: true }),
    onClose: () => { closed = true; },
    onBusyChange: () => {},
    onClearError: () => {},
    onShowError: () => assert.fail('unexpected error'),
    onPartialFailure: () => assert.fail('unexpected partial failure'),
  });
  assert.equal(closed, true);
  assert.deepEqual(hookedIds, ['a', 'b']);

  let shownError = '';
  let partialState = null;
  let closedOnFail = false;
  const busyTrace = [];
  await executeSelectedSignOut({
    chosen: [samples[0], samples[1]],
    totalCount: 3,
    accounts: samples.slice(0, 3),
    opts: options,
    callApi: async (_opts, path) => ({ ok: path.includes('/a/') }),
    onClose: () => { closedOnFail = true; },
    onBusyChange: (busy) => { busyTrace.push(busy); },
    onClearError: () => {},
    onShowError: (msg) => { shownError = msg; },
    onPartialFailure: (remaining, failedIds) => { partialState = { remaining, failedIds }; },
  });
  assert.equal(closedOnFail, false);
  assert.deepEqual(busyTrace, [true, false]);
  assert.match(shownError, /Signed out of 1 account\(s\), but 1 could not be signed out/);
  assert.deepEqual(partialState.failedIds, ['b']);
  assert.equal(partialState.remaining.length, 2);
});
