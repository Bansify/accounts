/**
 * =============================================================================
 * UNIVERSAL ACCOUNT WIDGET STYLES (`Shadow DOM` Encapsulated - Light & Dark)
 * Expressive Material You Account Switcher + Responsive Sheet/Popover
 * =============================================================================
 */

import { ACCOUNT_MENU_ACTIONS_CSS } from './account-menu-styles-actions.js';

export const ACCOUNT_MENU_CSS = `
:host {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  font-family: 'Space Grotesk', sans-serif;
  line-height: 1.4;
  box-sizing: border-box;
}

button, input, select, textarea { font-family: inherit; }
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
  --gw-active-border: rgba(75, 70, 200, 0.22);
  --gw-shadow: 0 20px 48px rgba(18, 17, 24, 0.18), 0 2px 8px rgba(18, 17, 24, 0.08);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  font-family: 'Space Grotesk', sans-serif;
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
  --gw-active-border: rgba(194, 192, 255, 0.26);
  --gw-shadow: 0 24px 56px rgba(0, 0, 0, 0.62), 0 2px 10px rgba(0, 0, 0, 0.38);
}

.gw-sheet .gw-avatar {
  border-radius: 999px;
  overflow: hidden;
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
  min-height: 64px;
  padding: 10px 8px 10px 14px;
  gap: 12px;
  background: transparent;
}
.gw-account-link:hover { background: transparent; }
.gw-active-card {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--gw-card);
  border: 1px solid var(--gw-active-border);
  border-radius: 22px;
  padding: 6px 10px 6px 6px;
  flex-shrink: 0;
}
.gw-active-head {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 8px 8px 8px 10px;
  border-radius: 16px;
  text-decoration: none;
  color: var(--gw-text);
  transition: background 0.14s ease;
}
.gw-active-head:hover { background: var(--gw-card-hover); }
.gw-active-name {
  display: block;
  min-width: 0;
  flex: 0 1 auto;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 16px;
  font-weight: 600;
  color: var(--gw-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gw-settings-btn {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin-right: 13px;
  border-radius: 999px;
  color: var(--gw-subtext);
  text-decoration: none;
  flex-shrink: 0;
  transition: background 0.14s ease, color 0.14s ease, transform 0.14s ease;
}
.gw-settings-btn:hover {
  background: rgba(127, 127, 127, 0.16);
  color: var(--gw-text);
  transform: rotate(22deg);
}
.gw-settings-btn-active {
  margin-right: 2px;
  width: 38px;
  height: 38px;
  background: rgba(127, 127, 127, 0.10);
  color: var(--gw-text);
}
.gw-settings-btn-active:hover {
  background: rgba(127, 127, 127, 0.22);
}
.gw-section-label {
  margin: 14px 6px 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--gw-subtext);
}
.gw-icon-btn {
  display: inline-grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 999px;
  background: var(--gw-card);
  color: var(--gw-text);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.14s ease;
}
.gw-icon-btn:hover { background: var(--gw-card-hover); }
.gw-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 56px;
  padding: 10px 14px;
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
.gw-acct-meta { flex: 1; min-width: 0; }
.gw-acct-name {
  display: block; min-width: 0; flex: 0 1 auto;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 14.5px; font-weight: 500; color: var(--gw-text);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.gw-acct-email {
  display: block; font-family: 'Space Grotesk', sans-serif;
  font-size: 12px; font-weight: 500; color: var(--gw-subtext);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px;
}
.gw-badge {
  padding: 2px 8px; border-radius: 999px; background: #4B46C8;
  color: #ffffff; font-size: 11px; font-weight: 700; flex-shrink: 0;
}
${ACCOUNT_MENU_ACTIONS_CSS}`;
