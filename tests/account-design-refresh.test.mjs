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

test('shared account menu uses Bansify indigo and matched dark surfaces', () => {
  assert.match(menuCss, /--gw-accent: #4b46c8/);
  assert.match(menuCss, /--gw-surface: #121118/);
  assert.match(menuCss, /prefers-reduced-motion/);
});
