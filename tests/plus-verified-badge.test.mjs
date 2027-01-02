import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAccountSheetHtml } from '../public/widget/account-menu.js';
import {
  clearMenuEntitlementsCache,
  fetchMenuEntitlements,
  parseEntitlementsPayload,
} from '../public/widget/account-menu-plus.js';

test('parseEntitlementsPayload derives Plus ring and blue tick flags accurately', () => {
  assert.deepEqual(parseEntitlementsPayload(null), {
    hasPlus: false,
    hasVerifiedBadge: false,
    extraDriveGb: 0,
  });
  assert.deepEqual(
    parseEntitlementsPayload({
      entitlements: {
        'bansify.plus': true,
        'accounts.verified_badge': true,
        'drive.storage.extra_gb': 100,
      },
    }),
    {
      hasPlus: true,
      hasVerifiedBadge: true,
      extraDriveGb: 100,
    },
  );
  assert.deepEqual(
    parseEntitlementsPayload({ entitlements: { 'bansify.plus': true } }),
    {
      hasPlus: true,
      hasVerifiedBadge: false,
      extraDriveGb: 0,
    },
  );
  assert.deepEqual(
    parseEntitlementsPayload({ entitlements: { 'accounts.verified_badge': true } }),
    {
      hasPlus: true,
      hasVerifiedBadge: true,
      extraDriveGb: 0,
    },
  );
});

test('buildAccountSheetHtml renders Plus ring and verified blue tick only for entitled accounts', () => {
  const accounts = [
    { id: 'a', authuser: 0, username: 'plususer', name: 'Plus User', email: 'plususer@bansify.com' },
    { id: 'b', authuser: 1, username: 'freeuser', name: 'Free User', email: 'freeuser@bansify.com' },
  ];

  const html = buildAccountSheetHtml(
    {
      user: accounts[0],
      accounts,
      activeId: 'a',
      authuser: 0,
      hasPlus: true,
      hasVerifiedBadge: true,
    },
    { accountsWebOrigin: 'https://accounts.bansify.com' },
  );

  const ringCount = (html.match(/gw-plus-ring/g) || []).length;
  const tickCount = (html.match(/gw-verified-tick/g) || []).length;
  assert.equal(ringCount, 1, 'only the active entitled account should render the Plus ring');
  assert.equal(tickCount, 1, 'only the active verified account should render the blue tick');

  const freeHtml = buildAccountSheetHtml(
    {
      user: accounts[1],
      accounts,
      activeId: 'b',
      authuser: 1,
      hasPlus: false,
      hasVerifiedBadge: false,
    },
    { accountsWebOrigin: 'https://accounts.bansify.com' },
  );
  assert.equal((freeHtml.match(/gw-plus-ring/g) || []).length, 0);
  assert.equal((freeHtml.match(/gw-verified-tick/g) || []).length, 0);
});

test('fetchMenuEntitlements caches per authuser slot and fails closed on errors', async (t) => {
  clearMenuEntitlementsCache();
  const prevFetch = globalThis.fetch;
  let calls = 0;
  t.after(() => {
    globalThis.fetch = prevFetch;
    clearMenuEntitlementsCache();
  });

  globalThis.fetch = async (url, init) => {
    calls += 1;
    assert.equal(url, 'https://pay.bansify.com/api/v1/me/entitlements');
    assert.equal(init.credentials, 'include');
    const slot = init.headers['X-Bansify-Authuser'];
    if (slot === '1') return new Response('{}', { status: 500 });
    return new Response(
      JSON.stringify({ entitlements: { 'bansify.plus': true, 'accounts.verified_badge': true } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };

  const first = await fetchMenuEntitlements({ payOrigin: 'https://pay.bansify.com' }, 'bansify.com', 0);
  const second = await fetchMenuEntitlements({ payOrigin: 'https://pay.bansify.com' }, 'bansify.com', 0);
  assert.equal(first.hasPlus, true);
  assert.equal(first.hasVerifiedBadge, true);
  assert.equal(second.hasVerifiedBadge, true);
  assert.equal(calls, 1, 'second call within TTL should reuse cache');

  const failed = await fetchMenuEntitlements({ payOrigin: 'https://pay.bansify.com' }, 'bansify.com', 1);
  assert.deepEqual(failed, { hasPlus: false, hasVerifiedBadge: false, extraDriveGb: 0 });
  assert.equal(calls, 2, 'different authuser slot must fetch independently and fail closed');
});

test('account menu avatars stay circular inside the Plus ring and render the crisp verified tick', async () => {
  const { ACCOUNT_MENU_CSS } = await import('../public/widget/account-menu-styles.js');
  const { ACCOUNT_MENU_PLUS_CSS, VERIFIED_TICK_SVG } = await import('../public/widget/account-menu-plus.js');

  const sheetAvatarMatch = ACCOUNT_MENU_CSS.match(/\.gw-sheet\s+\.gw-avatar\s*\{[^}]*\}/);
  assert.ok(sheetAvatarMatch, 'expected .gw-sheet .gw-avatar rule');
  assert.match(sheetAvatarMatch[0], /border-radius:\s*999px/);
  assert.doesNotMatch(sheetAvatarMatch[0], /--gw-scallop/);

  const triggerRingMatch = ACCOUNT_MENU_PLUS_CSS.match(/\.gw-trigger\.has-plus-ring\s*\{[^}]*\}/);
  assert.ok(triggerRingMatch, 'expected .gw-trigger.has-plus-ring rule');
  assert.match(triggerRingMatch[0], /border:\s*0\s*;/);

  assert.match(VERIFIED_TICK_SVG, /fill="#1d9bf0"/);
  assert.match(VERIFIED_TICK_SVG, /stroke-linecap="round"/);
  assert.match(VERIFIED_TICK_SVG, /stroke-linejoin="round"/);
});
