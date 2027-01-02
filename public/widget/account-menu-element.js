/** Custom element registration for <bansify-account-menu> and legacy <gothwad-account-menu>. */

export function registerAccountMenuElements({
  accountMenu,
  callAccountsApi,
  accountMenuCss,
  accountMenuPlusCss,
  fetchMenuEntitlements,
  resolveEndpoints,
  esc,
  normalizeMenuAccount,
  renderAvatarMarkup,
}) {
  if (typeof globalThis.HTMLElement === 'undefined' || !globalThis.customElements) return;

  const defineAccountMenuTag = (tag) => {
    if (globalThis.customElements.get(tag)) return;
    class BansifyAccountMenuElement extends globalThis.HTMLElement {
      constructor() {
        super();
        this._root = this.attachShadow({ mode: 'open' });
        this._session = { authenticated: false, user: null, accounts: [], activeId: null, authuser: 0 };
        this._options = {};
      }

      connectedCallback() {
        this.renderButton();
        if (this.hasAttribute('auto-sso')) void this.refreshSession();
      }

      setSession(session, options = {}) {
        this._session = { ...this._session, ...session, authenticated: Boolean(session?.user) };
        this._options = { ...this._options, ...options };
        this.renderButton();
      }

      setEntitlements(ent = {}) {
        const hasVerifiedBadge = Boolean(ent?.hasVerifiedBadge);
        const hasPlus = Boolean(ent?.hasPlus) || hasVerifiedBadge;
        this._session = { ...this._session, hasPlus, hasVerifiedBadge };
        this.renderButton();
        if (accountMenu.isOpen()) {
          accountMenu.update({ hasPlus, hasVerifiedBadge });
        }
      }

      async refreshSession() {
        const res = await callAccountsApi(this._options, '/auth/me', 'GET');
        if (res.ok && res.data?.authenticated && res.data.user) {
          this._session = {
            authenticated: true,
            user: res.data.user,
            accounts: res.data.accounts || [],
            activeId: res.data.activeId || null,
            authuser: Number.isInteger(res.data.authuser) ? res.data.authuser : 0,
          };
          const { appDomain } = resolveEndpoints(this._options);
          const slot = this._session.authuser;
          void fetchMenuEntitlements(this._options, appDomain, slot).then((ent) => {
            if (!this._session.authenticated || this._session.authuser !== slot) return;
            this.setEntitlements(ent);
          });
        } else {
          this._session = { authenticated: false, user: null, accounts: [], activeId: null, authuser: 0, hasPlus: false, hasVerifiedBadge: false };
        }
        this.renderButton();
        this.dispatchEvent(new CustomEvent('bansify-session', { detail: this._session, bubbles: true }));
        this.dispatchEvent(new CustomEvent('gothwad-session', { detail: this._session, bubbles: true }));
        return this._session;
      }

      renderButton() {
        const size = Number(this.getAttribute('size') || 36);
        const { appDomain, accountsWebOrigin } = resolveEndpoints(this._options);
        const signInHref = `${accountsWebOrigin}/signin?next=${encodeURIComponent(globalThis.location?.href || accountsWebOrigin)}`;

        if (!this._session.authenticated || !this._session.user) {
          this._root.innerHTML = `<style>${accountMenuCss}${accountMenuPlusCss}</style>
            <a class="gw-signin-pill" href="${esc(signInHref)}">Sign in</a>`;
          return;
        }

        const acct = normalizeMenuAccount(this._session.user, this._session.authuser, appDomain);
        const hideTriggerRing = this.hasAttribute('hide-trigger-ring');
        const showRing = !hideTriggerRing && Boolean(this._session.hasPlus || this._session.hasVerifiedBadge || acct.hasPlus || acct.hasVerifiedBadge);
        this._root.innerHTML = `<style>${accountMenuCss}${accountMenuPlusCss}</style>
          <button type="button" class="gw-trigger${showRing ? ' has-plus-ring' : ''}" style="--gw-avatar-size:${size}px" aria-label="Account menu">
            ${showRing ? '<span class="gw-plus-ring" aria-hidden="true"></span>' : ''}${renderAvatarMarkup(acct, size - 4)}
          </button>`;
        this._root.querySelector('.gw-trigger')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (accountMenu.isOpen()) accountMenu.close();
          else accountMenu.open(this._session, { ...this._options, anchorEl: this });
        });
      }
    }
    globalThis.customElements.define(tag, BansifyAccountMenuElement);
  };

  defineAccountMenuTag('bansify-account-menu');
  defineAccountMenuTag('gothwad-account-menu');
}
