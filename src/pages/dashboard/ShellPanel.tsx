import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { VerifiedTick } from '../../components/VerifiedTick.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { getTheme, toggleTheme } from '../../lib/theme.ts';
import type { ThemeMode } from '../../lib/theme.ts';
import { AvatarView } from './AvatarView.tsx';
import { PARENT_SECTION_LABELS, SHELL_SECTIONS, findShellSection } from './shellConfig.ts';
import type { ParentSectionId, ShellTabId } from './shellConfig.ts';

interface ShellNavPanelProps {
  user: UserProfile;
  hasPlus?: boolean;
  hasVerifiedBadge?: boolean;
  activeShellTab: ShellTabId;
  onSelectShellTab: (tab: Exclude<ShellTabId, 'removed'>) => void;
  onOpenAccountSheet: (anchorEl?: HTMLElement | null) => void;
}

interface ShellCardHeaderProps {
  user: UserProfile;
  hasVerifiedBadge?: boolean;
  activeSection: ParentSectionId;
  activeShellTab: ShellTabId;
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

export function ShellNavPanel({
  user,
  hasPlus = false,
  hasVerifiedBadge = false,
  activeShellTab,
  onSelectShellTab,
  onOpenAccountSheet,
}: ShellNavPanelProps) {
  const [theme, setThemeState] = useState<ThemeMode>(() => getTheme());
  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
  const email = bansifyEmail(user.username);

  useEffect(() => {
    const sync = () => setThemeState(getTheme());
    window.addEventListener('bansify-theme-change', sync);
    return () => window.removeEventListener('bansify-theme-change', sync);
  }, []);

  useEffect(() => {
    let gesture: { startX: number; startY: number; mode: 'open' | 'close' } | null = null;

    const isMobileViewport = () => window.innerWidth <= 767;
    const hasBlockingDialog = () =>
      Boolean(document.querySelector('[role="dialog"]:not(.hidden), .bs-sheet:not(.hidden)'));

    const onTouchStart = (event: TouchEvent) => {
      if (!isMobileViewport() || event.touches.length !== 1 || hasBlockingDialog()) {
        gesture = null;
        return;
      }
      const touch = event.touches[0];
      const drawerOpen = document.body.classList.contains('bs-mobile-open');
      if (drawerOpen) {
        gesture = { startX: touch.clientX, startY: touch.clientY, mode: 'close' };
      } else if (touch.clientX <= 48) {
        gesture = { startX: touch.clientX, startY: touch.clientY, mode: 'open' };
      } else {
        gesture = null;
      }
    };

    const applySwipeDelta = (clientX: number, clientY: number, threshold: number) => {
      if (!gesture) return;
      const dx = clientX - gesture.startX;
      const dy = clientY - gesture.startY;
      if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) {
        gesture = null;
        return;
      }
      if (gesture.mode === 'open' && dx >= threshold && Math.abs(dx) > Math.abs(dy) * 1.15) {
        document.body.classList.add('bs-mobile-open');
        gesture = null;
      } else if (gesture.mode === 'close' && dx <= -threshold && Math.abs(dx) > Math.abs(dy) * 1.15) {
        document.body.classList.remove('bs-mobile-open');
        gesture = null;
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!gesture || event.touches.length !== 1) return;
      const touch = event.touches[0];
      applySwipeDelta(touch.clientX, touch.clientY, 40);
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (gesture && event.changedTouches.length > 0) {
        const touch = event.changedTouches[0];
        applySwipeDelta(touch.clientX, touch.clientY, 32);
      }
      gesture = null;
    };

    const onTouchCancel = () => {
      gesture = null;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && document.body.classList.contains('bs-mobile-open')) {
        document.body.classList.remove('bs-mobile-open');
      }
    };

    const onResize = () => {
      if (!isMobileViewport() && document.body.classList.contains('bs-mobile-open')) {
        document.body.classList.remove('bs-mobile-open');
      }
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('touchcancel', onTouchCancel, { passive: true });
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchCancel);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <aside className="bs-panel" aria-label="Account navigation">
      <div className="bs-brand">
        <button
          type="button"
          className="bs-brand-mark"
          aria-label="Toggle panel"
          onClick={() => {
            if (window.innerWidth > 767) togglePanelCollapsed();
          }}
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
          <AvatarView user={user} className="bs-avatar" plusRing={hasPlus || hasVerifiedBadge} />
          <span className="bs-profile-text">
            <span className="bs-name-with-tick">
              <span className="bs-profile-name">{fullName}</span>
              {hasVerifiedBadge && <VerifiedTick size={15} />}
            </span>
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
  );
}

export function ShellCardHeader({
  user,
  hasVerifiedBadge = false,
  activeSection,
  activeShellTab,
  onOpenAccountSheet,
}: ShellCardHeaderProps) {
  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
  const email = bansifyEmail(user.username);
  const currentShell = findShellSection(activeShellTab);

  return (
    <>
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
          {hasVerifiedBadge && <VerifiedTick size={14} />}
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
