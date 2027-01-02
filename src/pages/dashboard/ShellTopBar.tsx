import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { SETTINGS_INDEX, findSettings } from '../../lib/searchIndex.ts';
import type { SettingSearchItem } from '../../lib/searchIndex.ts';
import { AvatarView } from './AvatarView.tsx';
import { DOCK_APPS } from './shellConfig.ts';
import type { DialogKind, DockAppItem, ParentSectionId, ShellTabId } from './shellConfig.ts';

const QUICK_SEARCH_ITEMS: SettingSearchItem[] = SETTINGS_INDEX.filter((item) =>
  [
    'Add or change password',
    'Recovery email',
    'Your devices',
    'Storage',
    'Change your photo',
    'Theme & appearance',
  ].includes(item.title),
);

interface ShellTopBarProps {
  user: UserProfile;
  hasPlus?: boolean;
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

function toggleDockExpanded(force?: boolean) {
  const next = typeof force === 'boolean' ? force : !document.body.classList.contains('bs-dock-expanded');
  document.body.classList.toggle('bs-dock-expanded', next);
  try {
    localStorage.setItem('bs-dock-expanded', next ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function ShellTopBarAndDock({
  user,
  hasPlus = false,
  onSelectShellTab,
  onSelectParentSection,
  onOpenDialog,
  onOpenAccountSheet,
}: ShellTopBarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState(false);
  const [activeResult, setActiveResult] = useState(-1);
  const [openPaneApp, setOpenPaneApp] = useState<DockAppItem | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});

  const searchWrapRef = useRef<HTMLDivElement>(null);
  const topSearchInputRef = useRef<HTMLInputElement>(null);
  const trimmedQuery = searchQuery.trim();
  const matches = trimmedQuery ? findSettings(searchQuery) : [];
  const visibleItems = trimmedQuery ? matches : QUICK_SEARCH_ITEMS;

  const openSearchMode = () => {
    setSearchMode(true);
    setActiveResult(-1);
    window.setTimeout(() => {
      topSearchInputRef.current?.focus();
      topSearchInputRef.current?.select();
    }, 0);
  };

  const closeSearchMode = (clear = true) => {
    setSearchMode(false);
    setActiveResult(-1);
    if (clear) setSearchQuery('');
    topSearchInputRef.current?.blur();
  };

  const clearSearch = (blur = false) => {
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
      if (localStorage.getItem('bs-dock-expanded') === '1') {
        document.body.classList.add('bs-dock-expanded');
      }
    } catch {
      /* ignore */
    }
    return () => {
      document.body.classList.remove('bs-dock-expanded');
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('bs-has-pane', Boolean(openPaneApp));
    return () => document.body.classList.remove('bs-has-pane');
  }, [openPaneApp]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchMode(false);
        setActiveResult(-1);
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
        setActiveResult(-1);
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
    if (section !== 'people' && section !== 'apps') {
      onSelectShellTab(item.shellTab as Exclude<ShellTabId, 'removed'>);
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

      {searchMode && (
        <div
          className="bs-search-backdrop"
          aria-hidden="true"
          onClick={() => closeSearchMode(true)}
        />
      )}

      <header className="bs-top">
        <div
          className={`bs-top-inner${searchMode ? ' is-searching' : ''}`}
          ref={searchWrapRef}
        >
          {searchMode ? (
            <>
              <div
                className="bs-search is-open"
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
                    setActiveResult(-1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      closeSearchMode(true);
                    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      if (visibleItems.length > 0) {
                        setActiveResult((prev) =>
                          prev < 0
                            ? e.key === 'ArrowDown'
                              ? 0
                              : visibleItems.length - 1
                            : (prev + (e.key === 'ArrowDown' ? 1 : -1) + visibleItems.length) %
                              visibleItems.length,
                        );
                      }
                    } else if (e.key === 'Enter' && visibleItems.length > 0) {
                      e.preventDefault();
                      activateSearchMatch(visibleItems[activeResult < 0 ? 0 : activeResult]);
                    }
                  }}
                />
                <button
                  type="button"
                  className="bs-top-icon-btn bs-search-dismiss"
                  id="bs-search-close-btn"
                  aria-label="Close search"
                  title="Close search"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeSearchMode(true);
                  }}
                >
                  <Icon name="close" />
                </button>
              </div>

              <div className="bs-search-results" role="region" aria-label="Search results">
                {!trimmedQuery && (
                  <div className="bs-search-group-label">Quick access</div>
                )}
                {trimmedQuery && matches.length === 0 ? (
                  <div className="bs-search-empty">
                    No matching settings found.
                  </div>
                ) : (
                  visibleItems.map((item, idx) => (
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
                  aria-label="Toggle navigation"
                  title="Toggle navigation"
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
                <span className="bs-brand-name bs-top-title">
                  Bansify <span>Account</span>
                </span>
              </div>

              <div className="bs-top-actions">
                <button
                  type="button"
                  className="bs-top-icon-btn bs-search-mobile-btn"
                  id="bs-top-search-btn"
                  aria-label="Search account settings"
                  title="Search (Ctrl+K)"
                  onClick={(e) => {
                    e.stopPropagation();
                    openSearchMode();
                  }}
                >
                  <Icon name="search" />
                </button>

                <button
                  type="button"
                  className="bs-mobile-avatar"
                  title="Switch or manage Bansify Account"
                  aria-label="Account"
                  onClick={(e) => onOpenAccountSheet(e.currentTarget)}
                >
                  <AvatarView user={user} className="avatar" plusRing={hasPlus} />
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <aside className="bs-dock" aria-label="Bansify apps">
        <div className="bs-dock-head">
          <button
            type="button"
            className="bs-dock-collapse"
            aria-label="Collapse apps dock"
            title="Collapse apps dock"
            onClick={() => toggleDockExpanded(false)}
          >
            <Icon name="chevron_right" />
          </button>
          <span className="bs-brand-name bs-dock-title">
            Bansify <span>Apps</span>
          </span>
          <button
            type="button"
            className="bs-dock-avatar"
            title="Switch or manage Bansify Account"
            aria-label="Account"
            onClick={(e) => onOpenAccountSheet(e.currentTarget)}
          >
            <AvatarView user={user} className="avatar" plusRing={hasPlus} />
          </button>
        </div>
        <button
          type="button"
          className="bs-dock-rail-toggle"
          aria-label="Expand apps dock"
          title="Expand apps dock"
          onClick={() => toggleDockExpanded(true)}
        >
          <Icon name="chevron_left" />
        </button>
        <div className="bs-dock-divider" />
        <div className="bs-dock-tray">
          {DOCK_APPS.map((app) => {
            const isOpen = openPaneApp?.label === app.label;
            return (
              <button
                key={app.label}
                type="button"
                className={`bs-dock-app${isOpen ? ' is-active' : ''}`}
                title={app.label}
                aria-label={`Open ${app.label}`}
                aria-pressed={isOpen}
                onClick={() => setOpenPaneApp((curr) => (curr?.label === app.label ? null : app))}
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
                <span className="bs-dock-app-label">{app.label}</span>
              </button>
            );
          })}
        </div>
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
