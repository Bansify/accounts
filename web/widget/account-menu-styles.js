/**
 * =============================================================================
 * UNIVERSAL ACCOUNT WIDGET STYLES (`Shadow DOM` Encapsulated — Light & Dark)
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
  --gw-surface: #f1eff7;
  --gw-sheet-bg: #ECEAF3;
  --gw-card: #E4E1EC;
  --gw-card-hover: #DDD9E7;
  --gw-text: #1C1B22;
  --gw-subtext: #53515E;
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
  --gw-sheet-bg: #201E28;
  --gw-card: #2A2833;
  --gw-card-hover: #35333E;
  --gw-text: #E6E3EE;
  --gw-subtext: #C7C4D3;
  --gw-accent: #C2C0FF;
  --gw-danger: #FFB4AB;
  --gw-danger-bg: rgba(147, 0, 10, 0.35);
  --gw-border: rgba(255, 255, 255, 0.10);
  --gw-shadow: 0 24px 56px rgba(0, 0, 0, 0.62), 0 2px 10px rgba(0, 0, 0, 0.38);
}

.gw-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(10, 9, 15, 0.52);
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
    width: 404px;
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 74px);
    min-height: 0;
    border-radius: 32px;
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
  min-height: 40px;
  margin-bottom: 12px;
}

.gw-close {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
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
  padding-left: 8px;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.gw-stack {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex-shrink: 0;
}
.gw-account-row {
  display: flex;
  align-items: center;
  background: var(--gw-card);
  border: 1px solid transparent;
  border-radius: 6px;
  overflow: hidden;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.gw-account-row:hover {
  background: var(--gw-card-hover);
}
.gw-account-row:first-child { border-radius: 24px 24px 6px 6px; }
.gw-account-row:last-child { border-radius: 6px 6px 24px 24px; }
.gw-account-row:only-child { border-radius: 24px; }
.gw-account-row .gw-account-link {
  flex: 1;
  min-width: 0;
  min-height: 68px;
  padding: 12px 10px 12px 16px;
  gap: 14px;
  background: transparent;
}
.gw-account-link:hover { background: transparent; }
.gw-current-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #2E9B56;
  box-shadow: 0 0 0 3px rgba(46, 155, 86, 0.22);
  flex-shrink: 0;
}
.gw-slot-signout {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin-right: 12px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(127, 127, 127, 0.10);
  color: var(--gw-subtext);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}
.gw-slot-signout:hover { background: var(--gw-danger-bg); color: var(--gw-danger); }

.gw-row {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 60px;
  padding: 11px 18px;
  border: none;
  border-radius: 6px;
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
.gw-row.is-last { border-radius: 6px 6px 24px 24px; }

.gw-acct-meta {
  flex: 1;
  min-width: 0;
}
.gw-acct-name {
  display: block;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 15px;
  font-weight: 600;
  color: var(--gw-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gw-acct-email {
  display: block;
  font-size: 12.5px;
  font-weight: 400;
  color: var(--gw-subtext);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 1px;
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
  gap: 4px;
  margin-top: 12px;
  flex-shrink: 0;
}
.gw-action-icon {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #E8D5FC;
  color: #4B1C80;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.gw-brand-logo {
  width: 32px;
  height: 32px;
  display: block;
  flex-shrink: 0;
  border-radius: 50%;
}

.gw-manage-pill {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 56px;
  margin: 0;
  padding: 11px 18px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: var(--gw-card);
  color: var(--gw-text);
  text-decoration: none;
  font-size: 14.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.gw-primary-actions .gw-manage-pill:first-child {
  border-radius: 24px 24px 6px 6px;
}
.gw-primary-actions .gw-manage-pill:last-child {
  border-radius: 6px 6px 24px 24px;
}
.gw-primary-actions .gw-manage-pill:only-child {
  border-radius: 24px;
}
.gw-manage-pill:hover { background: var(--gw-card-hover); }
.gw-signout-all {
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 12px 0 0;
  padding: 13px 18px;
  border: 1px solid transparent;
  border-radius: 24px;
  background: var(--gw-danger-bg);
  color: var(--gw-danger);
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 13.5px;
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
  gap: 3px;
  margin-top: 12px;
}
.gw-extra-group .gw-row:first-child { border-radius: 24px 24px 6px 6px; }
.gw-extra-group .gw-row:last-child { border-radius: 6px 6px 24px 24px; }
.gw-extra-group .gw-row:only-child { border-radius: 24px; }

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
