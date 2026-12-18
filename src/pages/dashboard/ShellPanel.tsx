import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { getTheme, toggleTheme } from '../../lib/theme.ts';
import type { ThemeMode } from '../../lib/theme.ts';
import { AvatarView } from './AvatarView.tsx';
import { PARENT_SECTION_LABELS, SHELL_SECTIONS, findShellSection } from './shellConfig.ts';
import type { ParentSectionId, ShellTabId } from './shellConfig.ts';

interface ShellPanelProps {
  user: UserProfile;
  activeSection: ParentSectionId;
  activeShellTab: ShellTabId;
  onSelectShellTab: (tab: Exclude<ShellTabId, 'removed'>) => void;
  onOpenAccountSheet: (anchorEl?: HTMLElement | null) => void;
}

function togglePanelCollapsed(force?: boolean) {
  const next = typeof force === 'boolean' ? force : !document.body.classList.contains('bs-collapsed');
  document.body.classList.toggle('bs-collapsed', next);
  try {
    localStorage.setItem('bs-shell-collapsed', next ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function ShellPanelAndHeader({
  user,
  activeSection,
  activeShellTab,
  onSelectShellTab,
  onOpenAccountSheet,
}: ShellPanelProps) {
  const [theme, setThemeState] = useState<ThemeMode>(() => getTheme());
  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
  const email = bansifyEmail(user.username);
  const currentShell = findShellSection(activeShellTab);

  useEffect(() => {
    const sync = () => setThemeState(getTheme());
    window.addEventListener('bansify-theme-change', sync);
    return () => window.removeEventListener('bansify-theme-change', sync);
  }, []);

  return (
    <>
      <aside className="bs-panel" aria-label="Account navigation">
        <div className="bs-brand">
          <button
            type="button"
            className="bs-brand-mark"
            aria-label="Toggle panel"
            onClick={() => togglePanelCollapsed()}
          >
            <Icon name="account_circle" />
          </button>
          <span className="bs-brand-name">
            Bansify <span>Account</span>
          </span>
          <button
            type="button"
            className="bs-collapse"
            aria-label="Collapse panel"
            onClick={() => {
              if (window.innerWidth <= 767) {
                document.body.classList.remove('bs-mobile-open');
              } else {
                togglePanelCollapsed(true);
              }
            }}
          >
            <Icon name="chevron_left" />
          </button>
        </div>

        <nav className="bs-nav">
          {SHELL_SECTIONS.map((sec) => {
            const active = activeShellTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                className={`bs-nav-item${active ? ' is-active' : ''}`}
                data-section={sec.id}
                title={sec.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  document.body.classList.remove('bs-mobile-open');
                  onSelectShellTab(sec.id);
                }}
              >
                <Icon name={sec.icon} />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="bs-footer">
          <div className="bs-divider" />
          <div className="bs-expand-wrap">
            <button
              type="button"
              className="bs-expand-btn"
              title="Expand panel"
              aria-label="Expand panel"
              onClick={() => togglePanelCollapsed(false)}
            >
              <Icon name="chevron_right" />
            </button>
          </div>

          <button
            type="button"
            className="bs-profile"
            title="Switch or manage Bansify Account"
            onClick={(e) => onOpenAccountSheet(e.currentTarget)}
          >
            <AvatarView user={user} className="bs-avatar" />
            <span className="bs-profile-text">
              <span className="bs-profile-name">{fullName}</span>
              <span className="bs-profile-email">{email}</span>
            </span>
            <span
              className="bs-theme-inline"
              role="button"
              tabIndex={0}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={(e) => {
                e.stopPropagation();
                toggleTheme();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleTheme();
                }
              }}
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} />
            </span>
          </button>
        </div>
      </aside>

      <div className="bs-card-head">
        <div className="bs-card-head-left">
          <span className="bs-card-head-icon" id="bs-card-head-icon">
            <Icon name={currentShell.icon} />
          </span>
          <div className="bs-card-head-titles">
            <div className="bs-card-head-title" id="bs-card-head-title">
              {currentShell.label}
            </div>
            <div className="bs-card-head-sub" id="bs-card-head-sub">
              {currentShell.sub}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="bs-card-acct"
          title="Switch Bansify Account"
          onClick={(e) => onOpenAccountSheet(e.currentTarget)}
        >
          <span className="bs-card-acct-dot" />
          <span id="bs-card-acct-email">{email || fullName}</span>
        </button>
      </div>

      <span className="sr-only" id="current-section-context">
        {PARENT_SECTION_LABELS[activeSection]}
      </span>
      <span className="sr-only" id="menu-name">
        {fullName}
      </span>
      <span className="sr-only" id="menu-email">
        {email}
      </span>
    </>
  );
}
