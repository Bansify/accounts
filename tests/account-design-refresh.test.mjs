import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const refreshCss = readFileSync(new URL('../web/css/account-refresh.css', import.meta.url), 'utf8');
const menuCss = readFileSync(new URL('../web/widget/account-menu-styles.js', import.meta.url), 'utf8');

test('sign-in, signup, Google onboarding and account dashboard load the shared design refresh', () => {
  for (const path of [
    '../web/signin/index.html', '../web/signup/index.html',
    '../web/signin/google/index.html', '../web/me/index.html',
  ]) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(html, /\/css\/account-refresh\.css/);
  }
});

test('Google chooser, onboarding, MFA, fields and validation have visible design states', () => {
  for (const selector of ['#google-chooser', '#google-onboarding', '#google-mfa', '#google-create', '#google-error']) {
    assert.ok(refreshCss.includes(selector), `Missing Google state styling: ${selector}`);
  }
  assert.match(refreshCss, /\.auth-container-modern \.chooser-list/);
  assert.match(refreshCss, /prefers-reduced-motion/);
});

test('dashboard implements the account home, grouped settings, bento access and responsive navigation patterns', () => {
  for (const selector of ['.bs-panel', '.bs-nav-item.is-active', '.bs-card-head', '.dash-header', '.quick-grid', '.quick-item', '.home-recommendation', '.setting-row', '.storage-bar', '.activity-item', '.modal']) {
    assert.ok(refreshCss.includes(selector), `Missing account design component: ${selector}`);
  }
  assert.match(refreshCss, /@media \(max-width: 420px\)/);
  assert.match(refreshCss, /#e8d5fc/);
  assert.match(refreshCss, /#cdefd8/);
  assert.match(refreshCss, /font-family: 'Instrument Sans'/);
  assert.match(refreshCss, /'Space Grotesk'/);
});

test('shared account menu uses Bansify indigo and matched dark surfaces', () => {
  assert.match(menuCss, /--gw-accent: #4b46c8/);
  assert.match(menuCss, /--gw-surface: #121118/);
  assert.match(menuCss, /gw-account-row:first-child/);
  assert.match(menuCss, /prefers-reduced-motion/);
});
