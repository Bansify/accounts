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
  const [searchMode, setSearchMode] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeResult, setActiveResult] = useState(-1);
  const [openPaneApp, setOpenPaneApp] = useState<DockAppItem | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const topSearchInputRef = useRef<HTMLInputElement>(null);
  const matches = searchQuery.trim() ? findSettings(searchQuery) : [];

  const openSearchMode = () => {
    setSearchMode(true);
    if (searchQuery.trim()) setSearchOpen(true);
    window.setTimeout(() => {
      topSearchInputRef.current?.focus();
      topSearchInputRef.current?.select();
    }, 0);
  };

  const closeSearchMode = (clear = true) => {
    setSearchMode(false);
    setSearchOpen(false);
    setActiveResult(-1);
    if (clear) setSearchQuery('');
    topSearchInputRef.current?.blur();
  };

  const clearSearch = (blur = false) => {
    setSearchOpen(false);
    setSearchQuery('');
    setActiveResult(-1);
    if (blur) {
      setSearchMode(false);
      topSearchInputRef.current?.blur();
    }
  };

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
        if (!topSearchInputRef.current?.value.trim()) {
          setSearchMode(false);
        }
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('[role="dialog"]:not(.hidden)')
      ) {
        e.preventDefault();
        setSearchMode(true);
        window.setTimeout(() => {
          topSearchInputRef.current?.focus();
          topSearchInputRef.current?.select();
        }, 0);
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
    clearSearch(true);
    const section = item.section as ParentSectionId;
    onSelectParentSection(section, { focus: true, target: item.target });
    if (section === 'personal' && (item.target === 'pi-email' || item.dialog === 'recovery')) {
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

      <header className="bs-top">
        <div
          className={`bs-top-inner${searchMode ? ' is-searching' : ''}`}
          ref={searchWrapRef}
        >
          {searchMode ? (
            <>
              <button
                type="button"
                className="bs-top-icon-btn"
                aria-label="Close search"
                title="Back"
                onClick={() => closeSearchMode(true)}
              >
                <Icon name="arrow_back" />
              </button>

              <div
                className={`bs-search${searchOpen ? ' is-open' : ''}`}
                onClick={() => topSearchInputRef.current?.focus()}
              >
                <Icon name="search" className="bs-search-lead-icon" />
                <input
                  ref={topSearchInputRef}
                  type="search"
                  placeholder="Search Bansify Account"
                  aria-label="Search account settings"
                  autoFocus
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
                      closeSearchMode(true);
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
                    } else if (e.key === 'Enter' && matches.length > 0) {
                      e.preventDefault();
                      activateSearchMatch(matches[activeResult < 0 ? 0 : activeResult]);
                    }
                  }}
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    className="bs-search-close"
                    aria-label="Clear search"
                    title="Clear search"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearSearch(false);
                      topSearchInputRef.current?.focus();
                    }}
                  >
                    <Icon name="close" />
                  </button>
                )}
              </div>

              <div className={`bs-search-results${searchOpen && searchQuery.trim() ? '' : ' hidden'}`}>
                {searchOpen && searchQuery.trim() && matches.length === 0 ? (
                  <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--bs-muted)' }}>
                    No matching settings found.
                  </div>
                ) : (
                  matches.map((item, idx) => (
                    <button
                      key={`${item.title}-${idx}`}
                      type="button"
                      className={`bs-search-option${idx === activeResult ? ' is-selected search-active' : ''}`}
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
            </>
          ) : (
            <>
              <div className="bs-top-left">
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
                <span className="bs-top-title">
                  Bansify <span>Account</span>
                </span>
              </div>

              <div className="bs-top-actions">
                <button
                  type="button"
                  className="bs-top-icon-btn"
                  id="bs-top-search-btn"
                  aria-label="Search account settings"
                  title="Search"
                  onClick={openSearchMode}
                >
                  <Icon name="search" />
                </button>

                <button
                  type="button"
                  className="bs-top-icon-btn"
                  id="bs-top-settings-btn"
                  aria-label="Settings"
                  title="Settings"
                  onClick={() => onOpenDialog({ type: 'settings' })}
                >
                  <Icon name="settings" />
                </button>

                <button
                  type="button"
                  className="bs-mobile-avatar"
                  title="Switch or manage Bansify Account"
                  aria-label="Account"
                  onClick={(e) => onOpenAccountSheet(e.currentTarget)}
                >
                  <AvatarView user={user} className="avatar" />
                </button>
              </div>
            </>
          )}
        </div>
      </header>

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
