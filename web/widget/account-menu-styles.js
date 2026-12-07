/**
 * =============================================================================
 * UNIVERSAL ACCOUNT WIDGET STYLES (`Shadow DOM` Encapsulated — Light & Dark)
 * Uniform Account Rows + Responsive Sheet/Popover
 * =============================================================================
 */

export const ACCOUNT_MENU_CSS = `
:host {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  font-family: 'Roboto', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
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
  border: 2px solid rgba(11, 87, 208, 0.16);
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
  transition: transform 0.14s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}
.gw-trigger:hover {
  border-color: rgba(11, 87, 208, 0.45);
  box-shadow: 0 0 0 4px rgba(11, 87, 208, 0.10);
}
.gw-trigger:focus-visible {
  outline: 2px solid #0b57d0;
  outline-offset: 2px;
}

.gw-signin-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 18px;
  border-radius: 999px;
  background: #0b57d0;
  color: #ffffff;
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  border: none;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.15s ease, transform 0.12s ease;
}
.gw-signin-pill:hover { filter: brightness(1.07); }

.gw-avatar {
  position: relative;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  overflow: hidden;
  color: #ffffff;
  font-weight: 500;
  user-select: none;
  flex-shrink: 0;
}
.gw-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* Sheet Overlay & Surface Tokens */
.gw-layer {
  --gw-surface: #f5f6f7;
  --gw-card: #ffffff;
  --gw-card-hover: #f8f9fa;
  --gw-text: #18181b;
  --gw-subtext: #71717a;
  --gw-accent: #0494f4;
  --gw-danger: #b3261e;
  --gw-danger-bg: #fceeee;
  --gw-border: #e4e4e7;
  --gw-shadow: 0 12px 36px rgba(15, 23, 42, 0.18), 0 2px 6px rgba(15, 23, 42, 0.08);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  font-family: 'Plus Jakarta Sans', 'Roboto', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  color: var(--gw-text);
}

.gw-layer[data-theme="dark"] {
  --gw-surface: #2a2a2a;
  --gw-card: #212121;
  --gw-card-hover: #262626;
  --gw-text: #e4e4e7;
  --gw-subtext: #8e8e93;
  --gw-accent: #0494f4;
  --gw-danger: #f28b82;
  --gw-danger-bg: #3c2525;
  --gw-border: #333333;
  --gw-shadow: 0 16px 42px rgba(0, 0, 0, 0.56), 0 2px 8px rgba(0, 0, 0, 0.35);
}

.gw-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.32);
  animation: gwFadeIn 0.16s ease-out;
}

.gw-sheet {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: var(--gw-surface);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px 16px max(18px, env(safe-area-inset-bottom));
  animation: gwSlideUp 0.18s cubic-bezier(0.2, 0, 0, 1);
}

@media (min-width: 640px) {
  .gw-backdrop { background: transparent; }
  .gw-sheet {
    inset: auto;
    top: var(--gw-top, 58px);
    right: var(--gw-right, 16px);
    width: 396px;
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 74px);
    min-height: 0;
    border-radius: 28px;
    border: 1px solid var(--gw-border);
    box-shadow: var(--gw-shadow);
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
  margin-bottom: 10px;
}

.gw-close {
  display: inline-grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--gw-subtext);
  cursor: pointer;
  transition: background 0.14s ease;
}
.gw-close:hover { background: rgba(127, 127, 127, 0.14); }
.gw-close:focus-visible { outline: 2px solid var(--gw-accent); }

/* Equal account rows; only the outermost corners form the rounded group. */
.gw-heading {
  margin: 0;
  padding-left: 8px;
  font-size: 15px;
  font-weight: 500;
  letter-spacing: 0.1px;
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
  border-radius: 4px;
  overflow: hidden;
}
.gw-account-row:first-child { border-radius: 24px 24px 4px 4px; }
.gw-account-row:last-child { border-radius: 4px 4px 24px 24px; }
.gw-account-row:only-child { border-radius: 24px; }
.gw-account-row .gw-account-link {
  flex: 1;
  min-width: 0;
  min-height: 68px;
  padding: 12px 8px 12px 18px;
  gap: 12px;
  background: transparent;
}
.gw-account-link:hover { background: var(--gw-card-hover); }
.gw-current-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--gw-subtext);
  flex-shrink: 0;
}
.gw-slot-signout {
  display: grid;
  place-items: center;
  width: 36px;
  height: 40px;
  margin-right: 8px;
  padding: 0;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: var(--gw-subtext);
  cursor: pointer;
  flex-shrink: 0;
}
.gw-slot-signout:hover { background: var(--gw-danger-bg); color: var(--gw-danger); }

.gw-row {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  min-height: 60px;
  padding: 11px 20px;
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
.gw-row.is-last { border-radius: 4px 4px 24px 24px; }

.gw-acct-meta {
  flex: 1;
  min-width: 0;
}
.gw-acct-name {
  display: block;
  font-size: 14.5px;
  font-weight: 500;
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
}

.gw-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--gw-accent);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.gw-primary-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
  flex-shrink: 0;
}
.gw-action-icon {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.gw-brand-logo { display: block; flex-shrink: 0; border-radius: 50%; }

.gw-manage-pill {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  min-height: 56px;
  margin: 0;
  padding: 12px 22px;
  border: 1px solid var(--gw-border);
  border-radius: 999px;
  background: var(--gw-card);
  color: var(--gw-text);
  text-decoration: none;
  font-size: 14.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.14s ease;
}
.gw-manage-pill:hover { background: var(--gw-card-hover); }
.gw-signout-all {
  align-self: center;
  margin: 14px 0 0;
  padding: 9px 14px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--gw-subtext);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.gw-signout-all:hover { background: var(--gw-danger-bg); color: var(--gw-danger); }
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
  font-size: 12.5px;
  color: var(--gw-subtext);
}
.gw-footer a {
  color: var(--gw-subtext);
  text-decoration: none;
  padding: 4px 6px;
  border-radius: 6px;
}
.gw-footer a:hover { background: rgba(127, 127, 127, 0.12); }

/* Bansify expressive account menu palette, shared by Accounts, Mail and other clients. */
.gw-layer {
  --gw-surface: #f7f5fa;
  --gw-card: #ffffff;
  --gw-card-hover: #f1eff7;
  --gw-text: #1c1b22;
  --gw-subtext: #696775;
  --gw-accent: #4b46c8;
  --gw-danger: #a22b25;
  --gw-danger-bg: #fff0ef;
  --gw-border: #d9d6e2;
  --gw-shadow: 0 18px 52px rgba(38, 34, 76, .2), 0 3px 10px rgba(38, 34, 76, .08);
  font-family: 'Instrument Sans', 'Segoe UI', system-ui, sans-serif;
}
.gw-layer[data-theme="dark"] {
  --gw-surface: #121118;
  --gw-card: #201e28;
  --gw-card-hover: #2a2833;
  --gw-text: #e6e3ee;
  --gw-subtext: #c7c4d3;
  --gw-accent: #c2c0ff;
  --gw-danger: #ffb4ab;
  --gw-danger-bg: #3b2023;
  --gw-border: #464452;
  --gw-shadow: 0 20px 54px rgba(0, 0, 0, .58), 0 3px 10px rgba(0, 0, 0, .3);
}
.gw-trigger { border-color: rgba(75, 70, 200, .24); }
.gw-trigger:hover { border-color: rgba(75, 70, 200, .6); box-shadow: 0 0 0 4px rgba(75, 70, 200, .12); }
.gw-trigger:focus-visible, .gw-close:focus-visible, .gw-slot-signout:focus-visible,
.gw-manage-pill:focus-visible, .gw-signout-all:focus-visible { outline-color: #4b46c8; }
.gw-signin-pill { background: #4b46c8; font-family: inherit; font-weight: 650; }
.gw-heading { font-family: 'Space Grotesk', 'Segoe UI', sans-serif; font-weight: 600; letter-spacing: -.02em; }
.gw-account-row { border: 1px solid color-mix(in srgb, var(--gw-border) 78%, transparent); }
.gw-account-row + .gw-account-row { border-top: 0; }
.gw-account-row:first-child { border-radius: 22px 22px 4px 4px; }
.gw-account-row:last-child { border-radius: 4px 4px 22px 22px; }
.gw-account-row:only-child { border-radius: 22px; }
.gw-account-row .gw-account-link { min-height: 72px; }
.gw-close:hover, .gw-slot-signout:hover { background: var(--gw-card-hover); }
.gw-footer a:focus-visible { outline: 2px solid var(--gw-accent); outline-offset: 1px; }
@media (prefers-reduced-motion: reduce) {
  .gw-backdrop, .gw-sheet { animation-duration: .01ms; }
  *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
}
`;
