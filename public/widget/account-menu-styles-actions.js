/** Action bar, sign-out selector, inline error, focus ring, and footer styles for the account menu. */

export const ACCOUNT_MENU_ACTIONS_CSS = `
.gw-limit-note {
  margin: 12px 4px 0;
  font-size: 12px;
  color: var(--gw-subtext);
  text-align: center;
}
.gw-action-bar {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 14px;
  flex-shrink: 0;
}
.gw-add-pill, .gw-signout-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 46px;
  padding: 0 14px;
  border-radius: 999px;
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, filter 0.14s ease, opacity 0.14s ease;
}
.gw-add-pill {
  background: var(--gw-card);
  border: 1px solid var(--gw-border);
  color: var(--gw-text);
}
.gw-add-pill:hover { background: var(--gw-card-hover); }
.gw-add-pill[aria-disabled="true"] { opacity: 0.55; }
.gw-signout-trigger {
  background: var(--gw-danger-bg);
  border: 1px solid rgba(197, 34, 68, 0.20);
  color: var(--gw-danger);
}
.gw-signout-trigger:hover { filter: brightness(1.06); }
.gw-signout-hint { margin: 0 4px 12px; font-size: 13px; color: var(--gw-subtext); line-height: 1.45; }
.gw-select-row {
  position: relative; display: flex; align-items: center; gap: 12px;
  padding: 12px 14px; min-height: 64px; cursor: pointer;
}
.gw-select-row.is-selected { background: var(--gw-card-hover); border-color: rgba(194, 192, 255, 0.35); }
.gw-select-input { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none; }
.gw-select-check {
  width: 22px; height: 22px; border-radius: 7px; border: 2px solid var(--gw-outline);
  display: inline-grid; place-items: center; flex-shrink: 0; color: #fff;
  transition: background 0.13s ease, border-color 0.13s ease;
}
.gw-select-row.is-selected .gw-select-check { background: #4B46C8; border-color: #4B46C8; }
.gw-select-input:focus-visible + .gw-select-check { outline: 2px solid var(--gw-accent); outline-offset: 2px; }
.gw-signout-controls { display: flex; align-items: center; justify-content: space-between; margin: 10px 4px 0; }
.gw-link-btn {
  background: transparent; border: none; color: var(--gw-accent);
  font-size: 13px; font-weight: 600; padding: 6px 8px; border-radius: 999px; cursor: pointer;
}
.gw-link-btn:hover { background: var(--gw-card); }
.gw-signout-confirm {
  align-self: stretch; display: flex; align-items: center; justify-content: center;
  gap: 8px; margin: 10px 0 0; padding: 12px 18px;
  border: 1px solid rgba(197, 34, 68, 0.22); border-radius: 999px;
  background: var(--gw-danger-bg); color: var(--gw-danger);
  font-family: 'Space Grotesk', system-ui, sans-serif; font-size: 14px; font-weight: 600;
  cursor: pointer; transition: filter 0.14s ease, opacity 0.14s ease;
}
.gw-signout-confirm:hover:not(:disabled) { filter: brightness(1.06); }
.gw-signout-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
.gw-inline-error {
  margin-top: 10px; padding: 10px 14px; border-radius: 14px;
  background: var(--gw-danger-bg); color: var(--gw-danger);
  font-size: 13px; font-weight: 500; line-height: 1.4;
}
.gw-active-head:focus-visible, .gw-settings-btn:focus-visible, .gw-add-pill:focus-visible, .gw-signout-trigger:focus-visible, .gw-signout-confirm:focus-visible, .gw-icon-btn:focus-visible, .gw-link-btn:focus-visible {
  outline: 2px solid var(--gw-accent); outline-offset: -2px;
}
.gw-extra-group { display: flex; flex-direction: column; gap: 2px; margin-top: 12px; }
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
