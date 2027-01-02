/**
 * =============================================================================
 * UNIVERSAL ACCOUNT WIDGET - PURE DATA NORMALIZERS & HTML TEMPLATE
 * =============================================================================
 */

import { VERIFIED_TICK_SVG } from './account-menu-plus.js';

export const MAX_BROWSER_ACCOUNTS = 10;

const AVATAR_PALETTE = [
  '#9334a6', '#0b57d0', '#0d652d', '#c5221f', '#00639b', '#b06000', '#7627bb', '#185abc',
];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

export function avatarColorFor(seed) {
  const s = String(seed || 'u').toLowerCase();
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function initialsFrom(item) {
  const full = `${item?.firstName || item?.first_name || ''} ${item?.lastName || item?.last_name || ''}`.trim()
    || String(item?.name || item?.username || '?').trim();
  const parts = full.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return full.slice(0, 1).toUpperCase() || '?';
}

export function resolveEndpoints(opts = {}) {
  const scriptOrigin = (() => {
    try {
      const u = new URL(import.meta.url);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : '';
    } catch {
      return '';
    }
  })();
  const locHost = globalThis.location?.hostname || 'localhost';
  const locOrigin = globalThis.location?.origin || 'http://localhost:3000';

  const accountsWebOrigin = (
    opts.accountsWebOrigin
    || scriptOrigin
    || locOrigin
  ).replace(/\/+$/, '');

  const inferredDomain = (() => {
    if (opts.appDomain) return String(opts.appDomain).toLowerCase();
    try {
      const host = new URL(accountsWebOrigin).hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.e2b.app')) {
        return 'bansify.com';
      }
      return host.startsWith('accounts.') ? host.slice('accounts.'.length) : host;
    } catch {
      return locHost || 'bansify.com';
    }
  })();

  const accountsApiOrigin = (
    opts.accountsApiOrigin || `${accountsWebOrigin}/api`
  ).replace(/\/+$/, '');

  const ecosystemName = String(opts.ecosystemName || 'Bansify').trim() || 'Bansify';
  return { appDomain: inferredDomain, accountsWebOrigin, accountsApiOrigin, ecosystemName };
}

export function normalizeMenuAccount(raw, idx = 0, appDomain = 'bansify.com') {
  const username = String(raw?.username || '').trim().toLowerCase();
  const firstName = String(raw?.firstName ?? raw?.first_name ?? '').trim();
  const lastName = String(raw?.lastName ?? raw?.last_name ?? '').trim();
  const name = String(raw?.name || `${firstName} ${lastName}`.trim() || username || 'Account').trim();
  const authuser = Number.isInteger(raw?.authuser) ? raw.authuser : idx;
  const avatarUrl = raw?.avatarUrl || raw?.avatar_url || raw?.picture || null;
  const email = String(raw?.email || (username ? `${username}@${appDomain}` : '')).trim().toLowerCase();
  const hasVerifiedBadge = Boolean(raw?.hasVerifiedBadge || raw?.verified);
  const hasPlus = Boolean(raw?.hasPlus || raw?.isPlus) || hasVerifiedBadge;
  return {
    id: String(raw?.id || raw?.slot || authuser),
    authuser,
    username,
    name,
    firstName,
    lastName,
    email,
    avatarUrl: avatarUrl ? String(avatarUrl) : null,
    accountUrl: raw?.accountUrl || null,
    hasPlus,
    hasVerifiedBadge,
  };
}

export function renderAvatarMarkup(acct, sizePx = 40, plusRing = false) {
  const bg = avatarColorFor(acct?.username || acct?.email || acct?.name);
  const label = esc(initialsFrom(acct));
  const fontSize = Math.max(13, Math.round(sizePx * 0.42));
  const url = acct?.avatarUrl || acct?.avatar_url || acct?.picture || '';
  const inner = url
    ? `<span class="gw-avatar" style="width:${sizePx}px;height:${sizePx}px;background:${bg};font-size:${fontSize}px;">
      <img src="${esc(url)}" alt="" referrerpolicy="no-referrer" data-gw-avatar-img="${label}" />
    </span>`
    : `<span class="gw-avatar" style="width:${sizePx}px;height:${sizePx}px;background:${bg};font-size:${fontSize}px;">${label}</span>`;
  if (!plusRing) return inner;
  return `<span class="gw-avatar-ring-wrap"><span class="gw-plus-ring" aria-hidden="true"></span><span class="gw-avatar-ring-inner">${inner}</span></span>`;
}

const SVG = {
  accounts: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="8" r="4"/><path d="M2 20a8 8 0 0 1 10.5-7.6"/><circle cx="18" cy="17" r="3"/><path d="M18 13v1m0 6v1m-3.5-5.5.8.5m5.4 3 .8.5m0-4-.8.5m-5.4 3-.8.5"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18 9 12l6-6"/></svg>',
  plus: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="M19 16v6M22 19h-6"/></svg>',
  arrow: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  settings: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  logout: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
};

export const CHECK_SVG = SVG.check;

export function signOutConfirmLabel(selectedCount, totalCount) {
  if (selectedCount === 0) return 'Select an account to sign out';
  if (selectedCount === totalCount && totalCount > 1) return `Sign out of all accounts (${selectedCount})`;
  if (selectedCount === 1) return 'Sign out of 1 account';
  return `Sign out of ${selectedCount} accounts`;
}

export function detectHostTheme(explicitTheme) {
  if (explicitTheme === 'dark' || explicitTheme === 'light') return explicitTheme;
  const docEl = globalThis.document?.documentElement;
  if (docEl) {
    const attr = docEl.getAttribute?.('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    if (docEl.classList?.contains('dark')) return 'dark';
  }
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light';
}

export function buildAccountSheetHtml(state, opts = {}) {
  const { appDomain, accountsWebOrigin, ecosystemName } = resolveEndpoints(opts);
  const rawAccounts = Array.isArray(state.accounts) ? state.accounts : [];
  const normalized = rawAccounts.map((a, i) => normalizeMenuAccount(a, i, appDomain));
  const activeUser = normalizeMenuAccount(
    state.user || normalized.find((a) => a.id === state.activeId) || normalized[0] || {},
    state.authuser ?? 0,
    appDomain,
  );
  if (normalized.length === 0 && activeUser.username) normalized.push(activeUser);

  const activeIndex = normalized.findIndex((acct) =>
    acct.id === state.activeId || (activeUser.username && acct.username === activeUser.username));
  const ordered = activeIndex > 0
    ? [normalized[activeIndex], ...normalized.filter((_, index) => index !== activeIndex)]
    : normalized;
  const currentAcct = ordered[0] || activeUser;
  const otherAccounts = ordered.slice(1);
  const authuser = Number.isInteger(state.authuser) ? state.authuser : currentAcct.authuser;
  const nextUrl = opts.nextUrl || globalThis.location?.href || `${accountsWebOrigin}/u/${authuser}/me`;
  const addHref = `${accountsWebOrigin}/signin?choose=1&add=1&next=${encodeURIComponent(nextUrl)}`;
  const badges = opts.badges || {};
  const extraActions = Array.isArray(opts.extraActions) ? opts.extraActions : [];

  const manageUrlFor = (acct, isCurrent = false) => (
    isCurrent && opts.manageAccountHref
      ? opts.manageAccountHref
      : `${accountsWebOrigin}/u/${acct.authuser}/me`
  );

  const footerHtml = `<footer class="gw-footer">
    <a href="${esc(accountsWebOrigin)}/privacy" target="_blank" rel="noopener">Privacy policy</a>
    <span aria-hidden="true">&bull;</span>
    <a href="${esc(accountsWebOrigin)}/terms" target="_blank" rel="noopener">Terms of Service</a>
  </footer>`;

  if (state.signOutMode) {
    const selectedIds = new Set(Array.isArray(state.selectedSignOutIds) ? state.selectedSignOutIds : []);
    const validSelected = ordered.filter((acct) => selectedIds.has(acct.id));
    const allSelected = ordered.length > 0 && validSelected.length === ordered.length;
    const selectRowsHtml = ordered.map((acct, index) => {
      const isCurrent = index === 0;
      const checked = selectedIds.has(acct.id);
      const showVerified = acct.hasVerifiedBadge || (isCurrent && Boolean(state.hasVerifiedBadge || activeUser.hasVerifiedBadge));
      const showRing = acct.hasPlus || showVerified || (isCurrent && Boolean(state.hasPlus || activeUser.hasPlus));
      return `<label class="gw-account-row gw-select-row${checked ? ' is-selected' : ''}">
        <input type="checkbox" class="gw-select-input" data-gw-signout-pick="${esc(acct.id)}"${checked ? ' checked' : ''} />
        <span class="gw-select-check" aria-hidden="true">${checked ? CHECK_SVG : ''}</span>
        ${renderAvatarMarkup(acct, 40, showRing)}
        <span class="gw-acct-meta">
          <span class="gw-acct-name-row"><span class="gw-acct-name">${esc(acct.name)}</span>${showVerified ? VERIFIED_TICK_SVG : ''}</span>
          <span class="gw-acct-email">${esc(acct.email)}</span>
        </span>
      </label>`;
    }).join('');

    const confirmLabel = signOutConfirmLabel(validSelected.length, ordered.length);

    return `<div class="gw-backdrop" data-gw-action="close"></div>
    <div class="gw-sheet" role="dialog" aria-modal="true" aria-label="Sign out of ${esc(ecosystemName)} Accounts">
      <div class="gw-topbar">
        <div class="gw-topbar-brand">
          <button type="button" class="gw-icon-btn" data-gw-action="signout-cancel" aria-label="Back to account menu">${SVG.back}</button>
          <h2 class="gw-heading">Sign out</h2>
        </div>
        <button type="button" class="gw-close" data-gw-action="close" aria-label="Close account menu">${SVG.close}</button>
      </div>
      <p class="gw-signout-hint">${ordered.length > 1 ? 'Choose the accounts you want to sign out of on this browser.' : 'Confirm signing out of this account on this browser.'}</p>
      <div class="gw-stack" role="group" aria-label="Select accounts to sign out">
        ${selectRowsHtml}
      </div>
      <div class="gw-signout-controls">
        ${ordered.length > 1 ? `<button type="button" class="gw-link-btn" data-gw-action="signout-toggle-all">${allSelected ? 'Clear selection' : 'Select all'}</button>` : '<span></span>'}
        <button type="button" class="gw-link-btn" data-gw-action="signout-cancel">Cancel</button>
      </div>
      <button type="button" class="gw-signout-confirm" data-gw-action="signout-confirm"${validSelected.length === 0 ? ' disabled' : ''}>${SVG.logout}<span>${esc(confirmLabel)}</span></button>
      <div class="gw-inline-error" data-gw-error hidden role="alert"></div>
      ${footerHtml}
    </div>`;
  }

  const currentVerified = currentAcct.hasVerifiedBadge || Boolean(state.hasVerifiedBadge || activeUser.hasVerifiedBadge);
  const currentRing = currentAcct.hasPlus || currentVerified || Boolean(state.hasPlus || activeUser.hasPlus);
  const currentHref = typeof opts.accountHref === 'function'
    ? opts.accountHref(currentAcct)
    : `${accountsWebOrigin}/u/${currentAcct.authuser}/me`;
  const currentManageHref = manageUrlFor({ ...currentAcct, authuser }, true);

  const otherRowsHtml = otherAccounts.map((acct) => {
    const unread = Number(badges[acct.username] || 0);
    const showVerified = acct.hasVerifiedBadge;
    const showRing = acct.hasPlus || showVerified;
    const href = typeof opts.accountHref === 'function'
      ? opts.accountHref(acct)
      : `${accountsWebOrigin}/u/${acct.authuser}/me`;
    const manageHref = manageUrlFor(acct, false);
    return `<div class="gw-account-row">
      <a href="${esc(href)}" class="gw-row gw-account-link" data-gw-switch="${esc(acct.id)}" data-gw-authuser="${acct.authuser}">
        ${renderAvatarMarkup(acct, 38, showRing)}
        <span class="gw-acct-meta">
          <span class="gw-acct-name-row"><span class="gw-acct-name">${esc(acct.name)}</span>${showVerified ? VERIFIED_TICK_SVG : ''}</span>
          <span class="gw-acct-email">${esc(acct.email)}</span>
        </span>
        ${unread > 0 ? `<span class="gw-badge">${unread > 99 ? '99+' : unread}</span>` : ''}
      </a>
      <a href="${esc(manageHref)}" class="gw-settings-btn" data-gw-manage-slot="${esc(acct.id)}" data-gw-authuser="${acct.authuser}" title="Account settings" aria-label="Manage ${esc(acct.name)} account settings">${SVG.settings}</a>
    </div>`;
  }).join('');

  const atLimit = ordered.length >= MAX_BROWSER_ACCOUNTS;
  const extraHtml = extraActions.length > 0
    ? `<div class="gw-extra-group">
        ${extraActions.map((act, idx) => (act.href
          ? `<a href="${esc(act.href)}"${act.target ? ` target="${esc(act.target)}" rel="noopener noreferrer"` : ''} class="gw-row" data-gw-extra="${idx}">
            <span class="gw-acct-meta"><span class="gw-acct-name">${esc(act.label)}</span></span>
          </a>`
          : `<button type="button" class="gw-row" data-gw-extra="${idx}">
            <span class="gw-acct-meta"><span class="gw-acct-name">${esc(act.label)}</span></span>
          </button>`)).join('')}
      </div>`
    : '';

  return `<div class="gw-backdrop" data-gw-action="close"></div>
  <div class="gw-sheet" role="dialog" aria-modal="true" aria-label="${esc(ecosystemName)} Account menu">
    <div class="gw-topbar">
      <div class="gw-topbar-brand">
        <span class="gw-brand-scallop" aria-hidden="true">${SVG.accounts}</span>
        <h2 class="gw-heading">${esc(ecosystemName)} Accounts</h2>
      </div>
      <button type="button" class="gw-close" data-gw-action="close" aria-label="Close account menu">${SVG.close}</button>
    </div>

    <div class="gw-active-card">
      <a href="${esc(currentHref)}" class="gw-active-head" data-gw-switch="${esc(currentAcct.id)}" data-gw-authuser="${currentAcct.authuser}" aria-current="true">
        ${renderAvatarMarkup(currentAcct, 46, currentRing)}
        <span class="gw-acct-meta">
          <span class="gw-acct-name-row"><span class="gw-active-name">${esc(currentAcct.name)}</span>${currentVerified ? VERIFIED_TICK_SVG : ''}</span>
          <span class="gw-acct-email">${esc(currentAcct.email)}</span>
        </span>
      </a>
      <a href="${esc(currentManageHref)}" class="gw-settings-btn gw-settings-btn-active" data-gw-manage-slot="${esc(currentAcct.id)}" data-gw-authuser="${authuser}" title="Account settings" aria-label="Manage ${esc(currentAcct.name)} account settings">${SVG.settings}</a>
    </div>

    ${otherAccounts.length > 0 ? `<div class="gw-section-label">Switch account</div>
    <div class="gw-stack" aria-label="Other signed-in accounts">
      ${otherRowsHtml}
    </div>` : ''}

    ${extraHtml}
    ${atLimit ? `<p class="gw-limit-note">Maximum ${MAX_BROWSER_ACCOUNTS} accounts signed in. Sign out of one to add another.</p>` : ''}
    <div class="gw-action-bar">
      <a href="${esc(addHref)}" class="gw-add-pill" data-gw-action="add-account"${atLimit ? ' aria-disabled="true"' : ''}>
        ${SVG.plus}<span>Add account</span>
      </a>
      <button type="button" class="gw-signout-trigger" data-gw-action="signout-open">
        ${SVG.logout}<span>Sign out</span>
      </button>
    </div>
    <div class="gw-inline-error" data-gw-error hidden role="alert"></div>
    ${footerHtml}
  </div>`;
}
