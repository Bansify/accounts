/**
 * =============================================================================
 * UNIVERSAL ACCOUNT WIDGET STYLES (`Shadow DOM` Encapsulated - Light & Dark)
 * Expressive Material You Account Switcher + Responsive Sheet/Popover
 * =============================================================================
 */

export const ACCOUNT_MENU_CSS = `
:host {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  font-family: 'Instrument Sans', 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  line-height: 1.4;
  box-sizing: border-box;
}

*, *::before, *::after { box-sizing: border-box; }

.gw-trigger {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: var(--gw-avatar-size, 36px);
  height: var(--gw-avatar-size, 36px);
  padding: 0;
  border: 2px solid rgba(75, 70, 200, 0.24);
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
  transition: transform 0.14s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}
.gw-trigger:hover {
  border-color: rgba(75, 70, 200, 0.55);
  box-shadow: 0 0 0 4px rgba(75, 70, 200, 0.14);
}
.gw-trigger:focus-visible {
  outline: 2px solid #4B46C8;
  outline-offset: 2px;
}

.gw-signin-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 18px;
  border-radius: 999px;
  background: #4B46C8;
  color: #ffffff;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  border: none;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.15s ease, transform 0.12s ease;
}
.gw-signin-pill:hover { filter: brightness(1.08); }

.gw-avatar {
  position: relative;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  overflow: hidden;
  color: #ffffff;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-weight: 700;
  user-select: none;
  flex-shrink: 0;
}
.gw-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Sheet Overlay & Expressive Material You Surface Tokens */
.gw-layer {
  --gw-scallop: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath fill='%23000' d='M50 0C55 0 58 6 63 7.5C68 9 74 5.5 78.5 9C83 12.5 81.5 19 85 23.5C88.5 28 95 28 97.5 33C100 38 95.5 43.5 96.5 49C97.5 54.5 102 60 99.5 65C97 70 90.5 70 87 74.5C83.5 79 85 85.5 80.5 89C76 92.5 70 89 65 90.5C60 92 57 98 50 98C43 98 40 92 35 90.5C30 89 24 92.5 19.5 89C15 85.5 16.5 79 13 74.5C9.5 70 3 70 0.5 65C-2 60 2.5 54.5 3.5 49C4.5 43.5 0 38 2.5 33C5 28 11.5 28 15 23.5C18.5 19 17 12.5 21.5 9C26 5.5 32 9 37 7.5C42 6 45 0 50 0Z'/%3E%3C/svg%3E");
  --gw-surface: #f7f5fa;
  --gw-sheet-bg: #f7f5fa;
  --gw-card: #eceaf3;
  --gw-card-hover: #e4e1ec;
  --gw-text: #1C1B22;
  --gw-subtext: #53515E;
  --gw-outline: #7A7787;
  --gw-accent: #4B46C8;
  --gw-danger: #C52244;
  --gw-danger-bg: #F6D4E3;
  --gw-border: rgba(120, 118, 130, 0.22);
  --gw-shadow: 0 20px 48px rgba(18, 17, 24, 0.18), 0 2px 8px rgba(18, 17, 24, 0.08);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  font-family: 'Instrument Sans', 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: var(--gw-text);
}

.gw-layer[data-theme="dark"] {
  --gw-surface: #2a2a2a;
  --gw-sheet-bg: #121118;
  --gw-card: #201E28;
  --gw-card-hover: #2A2833;
  --gw-text: #E6E3EE;
  --gw-subtext: #C7C4D3;
  --gw-outline: #918E9E;
  --gw-accent: #C2C0FF;
  --gw-danger: #FFB4AB;
  --gw-danger-bg: rgba(147, 0, 10, 0.30);
  --gw-border: rgba(255, 255, 255, 0.10);
  --gw-shadow: 0 24px 56px rgba(0, 0, 0, 0.62), 0 2px 10px rgba(0, 0, 0, 0.38);
}

.gw-sheet .gw-avatar {
  border-radius: 0;
  -webkit-mask: var(--gw-scallop) no-repeat center / contain;
  mask: var(--gw-scallop) no-repeat center / contain;
}

.gw-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(10, 9, 15, 0.56);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  animation: gwFadeIn 0.16s ease-out;
}

.gw-sheet {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: var(--gw-sheet-bg, var(--gw-surface));
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px 16px max(20px, env(safe-area-inset-bottom));
  animation: gwSlideUp 0.18s cubic-bezier(0.2, 0, 0, 1);
}

@media (min-width: 640px) {
  .gw-backdrop { background: transparent; backdrop-filter: none; -webkit-backdrop-filter: none; }
  .gw-sheet {
    inset: auto;
    top: var(--gw-top, 58px);
    right: var(--gw-right, 16px);
    width: 412px;
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 74px);
    min-height: 0;
    border-radius: 28px;
    border: 1px solid var(--gw-border);
    box-shadow: var(--gw-shadow);
    padding: 18px;
    animation: gwPopIn 0.15s cubic-bezier(0.2, 0, 0, 1);
  }
}

@keyframes gwFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes gwSlideUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes gwPopIn { from { opacity: 0; transform: scale(0.97) translateY(-6px); } to { opacity: 1; transform: scale(1) translateY(0); } }

.gw-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  margin-bottom: 14px;
}
.gw-topbar-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.gw-brand-scallop {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  background: #C6DCFF;
  color: #0C2E6B;
  flex-shrink: 0;
  -webkit-mask: var(--gw-scallop) no-repeat center / contain;
  mask: var(--gw-scallop) no-repeat center / contain;
}

.gw-close {
  display: inline-grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 999px;
  background: var(--gw-card);
  color: var(--gw-subtext);
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease, transform 0.14s ease;
}
.gw-close:hover { background: var(--gw-card-hover); color: var(--gw-text); transform: scale(1.04); }
.gw-close:focus-visible { outline: 2px solid var(--gw-accent); }

/* Equal account rows; only the outermost corners form the rounded group. */
.gw-heading {
  margin: 0;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 21px;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.gw-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex-shrink: 0;
}
.gw-account-row {
  display: flex;
  align-items: center;
  background: var(--gw-card);
  border: 1px solid transparent;
  border-radius: 4px;
  overflow: hidden;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.gw-account-row:hover {
  background: var(--gw-card-hover);
}
.gw-account-row:first-child { border-radius: 20px 20px 4px 4px; }
.gw-account-row:last-child { border-radius: 4px 4px 20px 20px; }
.gw-account-row:only-child { border-radius: 20px; }
.gw-account-row .gw-account-link {
  flex: 1;
  min-width: 0;
  min-height: 68px;
  padding: 12px 10px 12px 14px;
  gap: 12px;
  background: transparent;
}
.gw-account-link:hover { background: transparent; }
.gw-current-dot {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  background: #B8F3CC;
  color: #05391C;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  flex-shrink: 0;
}
.gw-current-dot::after {
  content: 'Active';
}
.gw-slot-signout {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  margin-right: 12px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(127, 127, 127, 0.12);
  color: var(--gw-subtext);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}
.gw-slot-signout:hover { background: var(--gw-danger-bg); color: var(--gw-danger); }

.gw-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 60px;
  padding: 11px 16px;
  border: none;
  border-radius: 4px;
  background: var(--gw-card);
  color: var(--gw-text);
  text-align: left;
  text-decoration: none;
  font-family: inherit;
  font-size: 14.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.13s ease;
}
.gw-row:hover { background: var(--gw-card-hover); }
.gw-row:focus-visible { outline: 2px solid var(--gw-accent); outline-offset: -2px; }
.gw-row.is-last { border-radius: 4px 4px 20px 20px; }

.gw-acct-meta {
  flex: 1;
  min-width: 0;
}
.gw-acct-name {
  display: block;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 15.5px;
  font-weight: 500;
  color: var(--gw-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gw-acct-email {
  display: block;
  font-family: 'Source Code Pro', 'Roboto Mono', ui-monospace, monospace;
  font-size: 12px;
  font-weight: 500;
  color: var(--gw-subtext);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}

.gw-badge {
  padding: 2px 9px;
  border-radius: 999px;
  background: #4B46C8;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}

.gw-primary-actions {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 14px;
  flex-shrink: 0;
}
.gw-manage-icon,
.gw-action-icon {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  -webkit-mask: var(--gw-scallop) no-repeat center / contain;
  mask: var(--gw-scallop) no-repeat center / contain;
}
.gw-manage-icon {
  background: #C6DCFF;
  color: #0C2E6B;
}
.gw-action-icon {
  background: #E8D5FC;
  color: #4B1C80;
}
.gw-brand-logo {
  width: 22px;
  height: 22px;
  display: block;
  flex-shrink: 0;
  border-radius: 6px;
}
.gw-action-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.gw-action-title {
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 15.5px;
  font-weight: 500;
  color: var(--gw-text);
  line-height: 1.3;
}
.gw-action-sub {
  font-size: 12.5px;
  font-weight: 400;
  color: var(--gw-subtext);
  line-height: 1.35;
  margin-top: 1px;
}
.gw-action-arrow {
  color: var(--gw-outline);
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
}

.gw-manage-pill {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 64px;
  margin: 0;
  padding: 12px 14px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: var(--gw-card);
  color: var(--gw-text);
  text-decoration: none;
  font-size: 14.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.gw-primary-actions .gw-manage-pill:first-child {
  border-radius: 20px 20px 4px 4px;
}
.gw-primary-actions .gw-manage-pill:last-child {
  border-radius: 4px 4px 20px 20px;
}
.gw-primary-actions .gw-manage-pill:only-child {
  border-radius: 20px;
}
.gw-manage-pill:hover { background: var(--gw-card-hover); }
.gw-manage-pill[aria-disabled="true"] { opacity: 0.62; }
.gw-inline-error {
  margin-top: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--gw-danger-bg);
  color: var(--gw-danger);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
}
.gw-signout-all {
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 14px 0 0;
  padding: 13px 18px;
  border: 1px solid rgba(255, 180, 171, 0.22);
  border-radius: 24px;
  background: var(--gw-danger-bg);
  color: var(--gw-danger);
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: filter 0.14s ease, transform 0.14s ease;
}
.gw-signout-all:hover { filter: brightness(1.06); }
.gw-slot-signout:focus-visible, .gw-manage-pill:focus-visible, .gw-signout-all:focus-visible {
  outline: 2px solid var(--gw-accent);
  outline-offset: -3px;
}

.gw-extra-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 12px;
}
.gw-extra-group .gw-row:first-child { border-radius: 20px 20px 4px 4px; }
.gw-extra-group .gw-row:last-child { border-radius: 4px 4px 20px 20px; }
.gw-extra-group .gw-row:only-child { border-radius: 20px; }

.gw-footer {
  margin-top: auto;
  padding-top: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 12px;
  color: var(--gw-subtext);
}
.gw-footer a {
  color: var(--gw-subtext);
  text-decoration: none;
  padding: 4px 8px;
  border-radius: 999px;
  transition: background 0.14s ease, color 0.14s ease;
}
.gw-footer a:hover { background: var(--gw-card); color: var(--gw-text); }
`;
