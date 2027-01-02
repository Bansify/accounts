/**
 * =============================================================================
 * UNIVERSAL ACCOUNT MENU & SILENT SSO SDK
 * Hosted once at `https://accounts.<domain>/widget/account-menu.js`
 * Used across Accounts (`/me`), Mail, Bansify Store, Console, Admin, Notes & Drive.
 * =============================================================================
 */

import { ACCOUNT_MENU_CSS } from './account-menu-styles.js';
import { ACCOUNT_MENU_PLUS_CSS, fetchMenuEntitlements } from './account-menu-plus.js';
import { executeSelectedSignOut, syncSignOutSelectionUI } from './account-menu-signout.js';
import { registerAccountMenuElements } from './account-menu-element.js';
import {
  MAX_BROWSER_ACCOUNTS,
  avatarColorFor,
  buildAccountSheetHtml,
  detectHostTheme,
  esc,
  initialsFrom,
  normalizeMenuAccount,
  renderAvatarMarkup,
  resolveEndpoints,
} from './account-menu-template.js';

export {
  MAX_BROWSER_ACCOUNTS,
  avatarColorFor,
  buildAccountSheetHtml,
  detectHostTheme,
  initialsFrom,
  normalizeMenuAccount,
  renderAvatarMarkup,
  resolveEndpoints,
};

const ME_MEMORY_CACHE_MS = 5_000;
const inflightMeCalls = new Map();
const recentMeResponses = new Map();

async function callAccountsApi(opts, path, method = 'GET', body = undefined) {
  const { accountsApiOrigin } = resolveEndpoints(opts);
  const cacheKey = `${accountsApiOrigin}:${Number.isInteger(opts.authuser) ? opts.authuser : ''}`;

  if (method !== 'GET') {
    recentMeResponses.clear();
  } else if (path === '/auth/me') {
    const cached = recentMeResponses.get(cacheKey);
    if (cached && Date.now() - cached.at < ME_MEMORY_CACHE_MS) {
      return cached.result;
    }
    const existing = inflightMeCalls.get(cacheKey);
    if (existing) return existing;
  }

  const headers = { Accept: 'application/json' };
  if (Number.isInteger(opts.authuser) && opts.authuser >= 0 && opts.authuser < MAX_BROWSER_ACCOUNTS) {
    headers['X-Bansify-Authuser'] = String(opts.authuser);
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const run = (async () => {
    const res = await fetch(`${accountsApiOrigin}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    const out = { ok: res.ok, status: res.status, data };
    if (method === 'GET' && path === '/auth/me' && out.ok) {
      recentMeResponses.set(cacheKey, { at: Date.now(), result: out });
    }
    return out;
  })();

  if (method === 'GET' && path === '/auth/me') {
    inflightMeCalls.set(cacheKey, run);
    try { return await run; }
    finally { inflightMeCalls.delete(cacheKey); }
  }
  return run;
}

class SheetOverlayController {
  constructor() {
    this.hostEl = null;
    this.shadow = null;
    this.layerEl = null;
    this.state = { user: null, accounts: [], activeId: null, authuser: 0 };
    this.opts = {};
    this._busy = false;
    this._lastFocusedEl = null;
    this._onKeyDown = (e) => {
      if (e.key === 'Escape') { this.close(); return; }
      if (e.key !== 'Tab' || !this.layerEl?.querySelectorAll) return;
      const items = [...this.layerEl.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])')];
      if (!items.length) return;
      const active = this.shadow?.activeElement || globalThis.document?.activeElement;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (active === first || !items.includes(active))) { e.preventDefault(); last.focus?.(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus?.(); }
    };
  }

  isOpen() {
    return Boolean(this.hostEl);
  }

  ensureMounted() {
    if (this.hostEl || !globalThis.document?.body) return;
    this.hostEl = document.createElement('div');
    this.hostEl.setAttribute('data-bansify-account-overlay', '1');
    if (typeof this.hostEl.attachShadow === 'function') {
      this.shadow = this.hostEl.attachShadow({ mode: 'open' });
    } else {
      this.shadow = this.hostEl;
    }
    const styleEl = document.createElement('style');
    styleEl.textContent = ACCOUNT_MENU_CSS + ACCOUNT_MENU_PLUS_CSS;
    this.layerEl = document.createElement('div');
    this.layerEl.className = 'gw-layer';
    this.shadow.appendChild(styleEl);
    this.shadow.appendChild(this.layerEl);
    document.body.appendChild(this.hostEl);
    globalThis.window?.addEventListener?.('keydown', this._onKeyDown);
  }

  open(nextState = {}, nextOpts = {}) {
    if (!this.isOpen()) {
      this._lastFocusedEl = nextOpts.anchorEl || globalThis.document?.activeElement || null;
    }
    this._busy = false;
    this.state = {
      ...this.state,
      ...nextState,
      signOutMode: false,
      selectedSignOutIds: [],
    };
    this.opts = { ...nextOpts };
    this.ensureMounted();
    this.render();
    this.layerEl?.querySelector?.('[data-gw-action="close"]')?.focus?.();
    if (
      typeof nextState.hasPlus !== 'boolean'
      && typeof nextState.hasVerifiedBadge !== 'boolean'
      && this.state.user
    ) {
      const { appDomain } = resolveEndpoints(this.opts);
      const slot = Number.isInteger(this.state.authuser) ? this.state.authuser : 0;
      const expectedSlot = slot;
      void fetchMenuEntitlements(this.opts, appDomain, slot).then((ent) => {
        if (!this.isOpen() || (Number.isInteger(this.state.authuser) ? this.state.authuser : 0) !== expectedSlot) return;
        if (ent.hasPlus || ent.hasVerifiedBadge) {
          this.update({ hasPlus: ent.hasPlus, hasVerifiedBadge: ent.hasVerifiedBadge });
        }
      });
    }
  }

  update(patchState = {}, patchOpts = null) {
    this.state = { ...this.state, ...patchState };
    if (patchOpts) this.opts = { ...this.opts, ...patchOpts };
    if (this.isOpen()) this.render();
  }

  close() {
    if (!this.hostEl) return;
    const restoreEl = this._lastFocusedEl;
    this._lastFocusedEl = null;
    this._busy = false;
    this.hostEl.remove();
    this.hostEl = null;
    this.shadow = null;
    this.layerEl = null;
    globalThis.window?.removeEventListener?.('keydown', this._onKeyDown);
    if (restoreEl && (restoreEl.isConnected !== false)) {
      const target = restoreEl.shadowRoot?.querySelector?.('.gw-trigger') || restoreEl;
      target.focus?.();
    }
    this.opts.onClose?.();
  }

  render() {
    if (!this.layerEl) return;
    this.layerEl.setAttribute('data-theme', detectHostTheme(this.opts.theme));
    const anchorRect = this.opts.anchorEl?.getBoundingClientRect?.();
    if (anchorRect && (anchorRect.width > 0 || anchorRect.height > 0) && globalThis.innerWidth) {
      const maxTop = Math.max(12, (globalThis.innerHeight || 800) - 480);
      const maxRight = Math.max(12, globalThis.innerWidth - 412);
      const top = Math.max(12, Math.min(Math.round(anchorRect.bottom + 10), maxTop));
      const right = Math.max(12, Math.min(Math.round(globalThis.innerWidth - anchorRect.right), maxRight));
      this.layerEl.style?.setProperty?.('--gw-top', `${top}px`);
      this.layerEl.style?.setProperty?.('--gw-right', `${right}px`);
    }
    this.layerEl.innerHTML = buildAccountSheetHtml(this.state, this.opts);
    this.bindEvents();
  }

  bindEvents() {
    if (!this.layerEl?.querySelectorAll) return;

    this.layerEl.querySelectorAll('[data-gw-avatar-img]').forEach((img) => {
      img.addEventListener('error', () => {
        const parent = img.parentElement;
        if (parent) parent.textContent = img.getAttribute('data-gw-avatar-img') || '?';
      });
    });

    this.layerEl.querySelectorAll('[data-gw-action="close"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close();
      });
    });

    this.layerEl.querySelectorAll('[data-gw-manage-slot]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        const slotId = btn.getAttribute('data-gw-manage-slot');
        const list = normalizedAccounts();
        const target = list.find((a) => a.id === slotId) || null;
        if (typeof this.opts.onManageAccount === 'function') {
          e.preventDefault();
          this.close();
          this.opts.onManageAccount(target);
        } else {
          this.close();
        }
      });
    });

    const addBtn = this.layerEl.querySelector('[data-gw-action="add-account"]');
    addBtn?.addEventListener('click', (e) => {
      const count = Array.isArray(this.state.accounts) ? this.state.accounts.length : 0;
      if (count >= MAX_BROWSER_ACCOUNTS) {
        e.preventDefault();
        const msg = `Maximum ${MAX_BROWSER_ACCOUNTS} accounts can stay signed in on one browser. Sign out of one first.`;
        const errEl = this.layerEl?.querySelector('[data-gw-error]');
        if (errEl) {
          errEl.textContent = msg;
          errEl.hidden = false;
        }
        this.opts.onError?.(msg);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      const href = addBtn.getAttribute('href');
      if (href) {
        e.preventDefault();
        this.close();
        globalThis.location?.assign?.(href);
      }
    });

    const normalizedAccounts = () => {
      const { appDomain } = resolveEndpoints(this.opts);
      const raw = Array.isArray(this.state.accounts) ? this.state.accounts : [];
      const list = raw.map((a, i) => normalizeMenuAccount(a, i, appDomain));
      if (list.length === 0 && this.state.user) {
        list.push(normalizeMenuAccount(this.state.user, this.state.authuser ?? 0, appDomain));
      }
      return list;
    };

    const showError = (msg) => {
      const errEl = this.layerEl?.querySelector('[data-gw-error]');
      if (errEl) {
        errEl.textContent = msg;
        errEl.hidden = false;
      }
      this.opts.onError?.(msg);
    };

    const syncSignOut = () => {
      syncSignOutSelectionUI(this.layerEl, normalizedAccounts(), this.state.selectedSignOutIds, this._busy);
    };

    this.layerEl.querySelector('[data-gw-action="signout-open"]')?.addEventListener('click', () => {
      const list = normalizedAccounts();
      const defaultSelected = this.state.activeId && list.some((a) => a.id === this.state.activeId)
        ? [this.state.activeId]
        : (list[0] ? [list[0].id] : []);
      this.update({ signOutMode: true, selectedSignOutIds: defaultSelected });
    });

    this.layerEl.querySelector('[data-gw-action="signout-cancel"]')?.addEventListener('click', () => {
      if (this._busy) return;
      this.update({ signOutMode: false, selectedSignOutIds: [] });
    });

    this.layerEl.querySelectorAll('[data-gw-signout-pick]').forEach((input) => {
      input.addEventListener('change', () => {
        const slotId = input.getAttribute('data-gw-signout-pick');
        if (!slotId) return;
        const next = new Set(Array.isArray(this.state.selectedSignOutIds) ? this.state.selectedSignOutIds : []);
        if (input.checked) next.add(slotId);
        else next.delete(slotId);
        this.state = { ...this.state, selectedSignOutIds: [...next] };
        // Sync rows and labels in place so keyboard focus stays on the toggled checkbox.
        syncSignOut();
      });
    });

    this.layerEl.querySelector('[data-gw-action="signout-toggle-all"]')?.addEventListener('click', () => {
      const list = normalizedAccounts();
      const selected = new Set(Array.isArray(this.state.selectedSignOutIds) ? this.state.selectedSignOutIds : []);
      const allSelected = list.length > 0 && list.every((a) => selected.has(a.id));
      this.state = { ...this.state, selectedSignOutIds: allSelected ? [] : list.map((a) => a.id) };
      syncSignOut();
    });

    this.layerEl.querySelector('[data-gw-action="signout-confirm"]')?.addEventListener('click', async () => {
      if (this._busy) return;
      const list = normalizedAccounts();
      const selected = new Set(Array.isArray(this.state.selectedSignOutIds) ? this.state.selectedSignOutIds : []);
      const chosen = list.filter((a) => selected.has(a.id));
      await executeSelectedSignOut({
        chosen,
        totalCount: list.length,
        accounts: this.state.accounts,
        opts: this.opts,
        callApi: callAccountsApi,
        onClose: () => this.close(),
        onBusyChange: (busy) => {
          this._busy = busy;
          syncSignOut();
        },
        onClearError: () => {
          const errEl = this.layerEl?.querySelector('[data-gw-error]');
          if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
        },
        onShowError: showError,
        onPartialFailure: (remaining, failedIds) => {
          if (remaining) {
            this.state = { ...this.state, accounts: remaining, selectedSignOutIds: failedIds };
            this.render();
          }
        },
      });
    });

    this.layerEl.querySelectorAll('[data-gw-extra]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const idx = Number(el.getAttribute('data-gw-extra'));
        const action = this.opts.extraActions?.[idx];
        if (action?.href && typeof action.onClick !== 'function') {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
          this.close();
          return;
        }
        if (action?.href) e.preventDefault();
        this.close();
        action?.onClick?.(e);
      });
    });

    this.layerEl.querySelectorAll('[data-gw-switch]').forEach((row) => {
      row.addEventListener('click', async (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
        e.preventDefault();
        const slotId = row.getAttribute('data-gw-switch');
        const list = normalizedAccounts();
        const target = list.find((a) => a.id === slotId);
        if (!target) return;
        this.close();
        if (typeof this.opts.onSwitchAccount === 'function') {
          await this.opts.onSwitchAccount(target);
          return;
        }
        const sw = await callAccountsApi(this.opts, '/auth/switch', 'POST', {
          id: target.id,
          authuser: target.authuser,
        });
        if (sw.ok) globalThis.location?.reload?.();
      });
    });
  }
}

export const BansifyAccountMenu = new SheetOverlayController();
export const GothwadAccountMenu = BansifyAccountMenu;

if (globalThis.window) {
  globalThis.window.BansifyAccountMenu = BansifyAccountMenu;
  globalThis.window.GothwadAccountMenu = BansifyAccountMenu;
}

registerAccountMenuElements({
  accountMenu: BansifyAccountMenu,
  callAccountsApi,
  accountMenuCss: ACCOUNT_MENU_CSS,
  accountMenuPlusCss: ACCOUNT_MENU_PLUS_CSS,
  fetchMenuEntitlements,
  resolveEndpoints,
  esc,
  normalizeMenuAccount,
  renderAvatarMarkup,
});
