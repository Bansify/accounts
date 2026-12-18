import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { findSettings } from '../../lib/searchIndex.ts';
import type { SettingSearchItem } from '../../lib/searchIndex.ts';
import { AvatarView } from './AvatarView.tsx';
import { DOCK_APPS } from './shellConfig.ts';
import type { DialogKind, DockAppItem, ParentSectionId, ShellTabId } from './shellConfig.ts';

interface ShellTopBarProps {
  user: UserProfile;
  onSelectShellTab: (tab: Exclude<ShellTabId, 'removed'>) => void;
  onSelectParentSection: (section: ParentSectionId, opts?: { focus?: boolean; target?: string }) => void;
  onOpenDialog: (dialog: DialogKind) => void;
  onOpenAccountSheet: (anchorEl?: HTMLElement | null) => void;
}

const SOCIAL_LINKS = [
  {
    label: 'Facebook',
    bg: 'linear-gradient(180deg,#18ACFE 0%,#0163E0 100%)',
    url: 'https://facebook.com/bansifyofficial',
    size: 20,
    path: 'M13.6 21v-7.6h2.6l.4-3h-3V8.5c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.1H7.7v3h2.6V21h3.3z',
  },
  {
    label: 'Instagram',
    bg: 'radial-gradient(circle at 30% 107%,#fdf497 0%,#fdf497 5%,#fd5949 45%,#d6249f 60%,#285AEB 90%)',
    url: 'https://instagram.com/bansifyofficial',
    size: 20,
    path: 'M12 4.4c2.5 0 2.8 0 3.7.1.9 0 1.4.2 1.7.3.5.2.8.4 1.1.7.3.3.5.6.7 1.1.1.3.3.8.3 1.7.1.9.1 1.2.1 3.7s0 2.8-.1 3.7c0 .9-.2 1.4-.3 1.7-.2.5-.4.8-.7 1.1-.3.3-.6.5-1.1.7-.3.1-.8.3-1.7.3-.9.1-1.2.1-3.7.1s-2.8 0-3.7-.1c-.9 0-1.4-.2-1.7-.3a3 3 0 0 1-1.8-1.8c-.1-.3-.3-.8-.3-1.7-.1-.9-.1-1.2-.1-3.7s0-2.8.1-3.7c0-.9.2-1.4.3-1.7.2-.5.4-.8.7-1.1.3-.3.6-.5 1.1-.7.3-.1.8-.3 1.7-.3.9-.1 1.2-.1 3.7-.1zm0-1.7c-2.5 0-2.9 0-3.8.1-1 0-1.7.2-2.3.4a4.6 4.6 0 0 0-2.7 2.7c-.2.6-.4 1.3-.4 2.3-.1.9-.1 1.3-.1 3.8s0 2.9.1 3.8c0 1 .2 1.7.4 2.3a4.6 4.6 0 0 0 2.7 2.7c.6.2 1.3.4 2.3.4.9.1 1.3.1 3.8.1s2.9 0 3.8-.1c1 0 1.7-.2 2.3-.4a4.6 4.6 0 0 0 2.7-2.7c.2-.6.4-1.3.4-2.3.1-.9.1-1.3.1-3.8s0-2.9-.1-3.8c0-1-.2-1.7-.4-2.3a4.6 4.6 0 0 0-2.7-2.7c-.6-.2-1.3-.4-2.3-.4-.9-.1-1.3-.1-3.8-.1zm0 4.6a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm4.9-8.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z',
  },
  {
    label: 'YouTube',
    bg: 'linear-gradient(180deg,#FF2626 0%,#D90000 100%)',
    url: 'https://youtube.com/@bansifyofficial',
    size: 20,
    path: 'M21.8 7.3a2.6 2.6 0 0 0-1.8-1.8C18.4 5 12 5 12 5s-6.4 0-8 .5a2.6 2.6 0 0 0-1.8 1.8C1.7 8.9 1.7 12 1.7 12s0 3.1.5 4.7a2.6 2.6 0 0 0 1.8 1.8c1.6.5 8 .5 8 .5s6.4 0 8-.5a2.6 2.6 0 0 0 1.8-1.8c.5-1.6.5-4.7.5-4.7s0-3.1-.5-4.7z',
    path2: 'M10 15.2V8.8l5.5 3.2-5.5 3.2z',
  },
  {
    label: 'X',
    bg: 'linear-gradient(180deg,#24292E 0%,#000000 100%)',
    url: 'https://x.com/bansifyofficial',
    size: 17,
    path: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  },
  {
    label: 'LinkedIn',
    bg: 'linear-gradient(180deg,#0E76A8 0%,#0A66C2 100%)',
    url: 'https://linkedin.com/company/bansifyofficial',
    size: 19,
    path: 'M6.9 8.6H3.8V20h3.1V8.6zM5.3 3.8a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM20.2 13.4c0-3.3-1.8-4.8-4.1-4.8-1.9 0-2.8 1-3.2 1.8V8.6H9.9V20H13v-6c0-1.6.3-3.1 2.2-3.1 1.9 0 1.9 1.8 1.9 3.2V20h3.1v-6.6z',
  },
  {
    label: 'Telegram',
    bg: 'linear-gradient(180deg,#37BBFE 0%,#007DBB 100%)',
    url: 'https://t.me/bansifyofficial',
    size: 20,
    path: 'M19.8 4.8L3.7 11c-1.1.4-1.1 1.1-.2 1.3l4.1 1.3 9.5-6c.5-.3.9-.1.5.2l-7.7 7-.3 4.2c.4 0 .6-.2.9-.4l2.2-2.1 4.5 3.3c.8.5 1.4.2 1.6-.8L21.5 6c.3-1.1-.4-1.6-1.7-1.2z',
  },
  {
    label: 'GitHub',
    bg: 'linear-gradient(180deg,#2F363D 0%,#161B22 100%)',
    url: 'https://github.com/Bansify',
    size: 20,
    path: 'M12 2.2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.58 9.58 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2.2z',
  },
];

function toggleShellCollapsed(force?: boolean) {
  const next = typeof force === 'boolean' ? force : !document.body.classList.contains('bs-collapsed');
  document.body.classList.toggle('bs-collapsed', next);
  try {
    localStorage.setItem('bs-shell-collapsed', next ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function ShellTopBarAndDock({
  user,
  onSelectShellTab,
  onSelectParentSection,
  onOpenDialog,
  onOpenAccountSheet,
}: ShellTopBarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeResult, setActiveResult] = useState(-1);
  const [openPaneApp, setOpenPaneApp] = useState<DockAppItem | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const topSearchInputRef = useRef<HTMLInputElement>(null);
  const matches = searchQuery.trim() ? findSettings(searchQuery) : [];

  useEffect(() => {
    try {
      if (localStorage.getItem('bs-shell-collapsed') === '1') {
        document.body.classList.add('bs-collapsed');
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.body.classList.toggle('bs-has-pane', Boolean(openPaneApp));
    return () => document.body.classList.remove('bs-has-pane');
  }, [openPaneApp]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('[role="dialog"]:not(.hidden)')
      ) {
        e.preventDefault();
        topSearchInputRef.current?.focus();
        topSearchInputRef.current?.select();
      }
    }
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  function activateSearchMatch(item: SettingSearchItem) {
    setSearchOpen(false);
    setSearchQuery('');
    setActiveResult(-1);
    const section = item.section as ParentSectionId;
    onSelectParentSection(section, { focus: true, target: item.target });
    if (section === 'personal' && (item.target === 'pi-email' || item.dialog === 'phone' || item.dialog === 'recovery')) {
      onSelectShellTab('contact');
    } else if (section === 'security' && (item.target === 'device-list' || item.target === 'btn-revoke-others')) {
      onSelectShellTab('devices');
    } else if (section === 'data' && item.target === 'dp-activity') {
      onSelectShellTab('activity');
    } else if (section === 'data' && item.target === 'dp-storage-card') {
      onSelectShellTab('storage');
    } else if (section !== 'people' && section !== 'apps') {
      onSelectShellTab(section);
    }

    if (item.dialog) {
      onOpenDialog({ type: item.dialog as DialogKind['type'] } as DialogKind);
    } else if (item.action === 'google') {
      onOpenDialog({ type: 'google-settings' });
    }
  }

  return (
    <>
      <div
        className="bs-drawer-backdrop"
        onClick={() => document.body.classList.remove('bs-mobile-open')}
      />

      <div className="bs-top">
        <div className="bs-search" ref={searchWrapRef}>
          <button
            type="button"
            className="bs-mobile-menu"
            aria-label="Open navigation"
            onClick={() => {
              if (window.innerWidth <= 767) {
                document.body.classList.toggle('bs-mobile-open');
              } else {
                toggleShellCollapsed();
              }
            }}
          >
            <Icon name="menu" />
          </button>
          <Icon name="search" />
          <input
            ref={topSearchInputRef}
            type="search"
            placeholder="Search account settings (Ctrl+K)"
            aria-label="Search account settings"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(Boolean(e.target.value.trim()));
              setActiveResult(-1);
            }}
            onFocus={() => {
              if (searchQuery.trim()) setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false);
              } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!searchOpen && searchQuery.trim()) setSearchOpen(true);
                if (matches.length > 0) {
                  setActiveResult((prev) =>
                    prev < 0
                      ? e.key === 'ArrowDown'
                        ? 0
                        : matches.length - 1
                      : (prev + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) %
                        matches.length,
                  );
                }
              } else if (e.key === 'Enter' && searchOpen && matches.length > 0) {
                e.preventDefault();
                activateSearchMatch(matches[activeResult < 0 ? 0 : activeResult]);
              }
            }}
          />
          <button
            type="button"
            className="bs-mobile-avatar"
            title="Switch or manage Bansify Account"
            aria-label="Account"
            onClick={(e) => onOpenAccountSheet(e.currentTarget)}
          >
            <AvatarView user={user} className="avatar" />
          </button>
          <div className={`bs-search-results${searchOpen ? '' : ' hidden'}`}>
            {searchOpen && matches.length === 0 ? (
              <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--bs-muted)' }}>
                No matching settings found.
              </div>
            ) : (
              matches.map((item, idx) => (
                <button
                  key={`${item.title}-${idx}`}
                  type="button"
                  className={`bs-search-option${idx === activeResult ? ' search-active' : ''}`}
                  onClick={() => activateSearchMatch(item)}
                >
                  <Icon name={item.icon} />
                  <span>
                    <span className="bs-search-option-title">{item.title}</span>
                    <span className="bs-search-option-sub">{item.sub}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="bs-social">
          {SOCIAL_LINKS.map((item) => (
            <a
              key={item.label}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${item.label} · @bansifyofficial`}
              aria-label={`${item.label} @bansifyofficial`}
              style={{ background: item.bg }}
            >
              <svg width={item.size} height={item.size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path fill="#fff" d={item.path} />
                {item.path2 && <path fill="#E60000" d={item.path2} />}
              </svg>
            </a>
          ))}
        </div>
      </div>

      <aside className="bs-dock" aria-label="Bansify apps">
        <button
          type="button"
          className="bs-dock-avatar"
          title="Switch or manage Bansify Account"
          aria-label="Account"
          onClick={(e) => onOpenAccountSheet(e.currentTarget)}
        >
          <AvatarView user={user} className="avatar" />
        </button>
        <div className="bs-dock-divider" />
        {DOCK_APPS.map((app) => (
          <div key={app.label} style={{ display: 'contents' }}>
            <button
              type="button"
              className="bs-dock-app"
              title={app.label}
              aria-label={`Open ${app.label}`}
              onClick={() => setOpenPaneApp(app)}
            >
              {!failedLogos[app.label] ? (
                <img
                  src={app.logo}
                  alt=""
                  loading="lazy"
                  onError={() => setFailedLogos((prev) => ({ ...prev, [app.label]: true }))}
                />
              ) : (
                <Icon name={app.icon} />
              )}
            </button>
            <div className="bs-dock-divider" />
          </div>
        ))}
      </aside>

      {openPaneApp && (
        <section className="bs-pane" aria-label={openPaneApp.label}>
          <div className="bs-pane-head">
            <span className="bs-dock-app">
              {!failedLogos[openPaneApp.label] ? (
                <img
                  src={openPaneApp.logo}
                  alt=""
                  onError={() => setFailedLogos((prev) => ({ ...prev, [openPaneApp.label]: true }))}
                />
              ) : (
                <Icon name={openPaneApp.icon} />
              )}
            </span>
            <span className="bs-pane-title">{openPaneApp.label}</span>
            <a
              className="bs-pane-btn"
              href={openPaneApp.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in tab"
              aria-label="Open in a new tab"
            >
              <Icon name="open_in_new" />
            </a>
            <button
              type="button"
              className="bs-pane-btn"
              title="Close"
              aria-label="Close"
              onClick={() => setOpenPaneApp(null)}
            >
              <Icon name="close" />
            </button>
          </div>
          <iframe src={openPaneApp.url} title={openPaneApp.label} loading="lazy" />
        </section>
      )}
    </>
  );
}
