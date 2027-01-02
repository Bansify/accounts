import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon.tsx';
import type { AccountSummary, UserProfile } from '../lib/accounts.ts';
import { parsePageAuthuser, syncMeBrowserUrl } from '../lib/authuser.ts';
import { getSession, toast } from '../lib/common.ts';
import { BANSIFY_CONFIG } from '../lib/config.ts';
import { useEntitlements } from '../lib/entitlements.ts';
import { bindViewAccount } from '../lib/viewContext.ts';
import { DataPrivacyTab } from './dashboard/DataPrivacyTab.tsx';
import { HomeTab } from './dashboard/HomeTab.tsx';
import { PeopleTab, AppsTab } from './dashboard/PeopleAppsTabs.tsx';
import { PersonalTab } from './dashboard/PersonalTab.tsx';
import { PhotoEditorDialog } from './dashboard/PhotoEditorDialog.tsx';
import { ProfileDialogs } from './dashboard/ProfileDialogs.tsx';
import { SecurityDialogs } from './dashboard/SecurityDialogs.tsx';
import { SecurityTab } from './dashboard/SecurityTab.tsx';
import {
  SettingsDialog,
  ShellCardHeader,
  ShellNavPanel,
  ShellTopBarAndDock,
} from './dashboard/ShellChrome.tsx';
import { DashboardSkeleton } from './dashboard/Skeletons.tsx';
import {
  VALID_PARENT_SECTIONS,
  defaultShellTabForParent,
  findShellSection,
  parseHashSection,
} from './dashboard/shellConfig.ts';
import type { DialogKind, ParentSectionId, ShellTabId } from './dashboard/shellConfig.ts';
import { useAccountSwitch } from './dashboard/useAccountSwitch.ts';
import { useDashboardData } from './dashboard/useDashboardData.ts';

export function DashboardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authuser, setAuthuser] = useState(0);
  const [activeSlot, setActiveSlot] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [bootError, setBootError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<ParentSectionId>(() =>
    parseHashSection(location.hash),
  );
  const [shellTab, setShellTab] = useState<ShellTabId>(() =>
    defaultShellTabForParent(parseHashSection(location.hash)),
  );
  const [dialog, setDialog] = useState<DialogKind | null>(null);

  const userRef = useRef<UserProfile | null>(null);
  const authuserRef = useRef(0);
  const accountsRef = useRef<AccountSummary[]>([]);
  userRef.current = user;
  authuserRef.current = authuser;
  accountsRef.current = accounts;

  const {
    activity,
    activityError,
    sessions,
    sessionsError,
    sessionsLoading,
    authData,
    authError,
    appsSummaryCount,
    appsSummaryError,
    securityOverview,
    resetAllSectionData,
    fetchActivityData,
    fetchSessionsData,
    fetchAuthorizationsData,
    fetchSecurityOverview,
    loadSectionData,
  } = useDashboardData();

  useEffect(() => {
    document.title = 'Bansify Account';
    document.body.classList.add('bs-shell-on');
    document.body.setAttribute('data-bs-tab', shellTab);
    return () => {
      document.body.classList.remove('bs-shell-on', 'bs-collapsed', 'bs-mobile-open');
      document.body.removeAttribute('data-bs-tab');
    };
  }, []);

  useEffect(() => {
    document.body.setAttribute('data-bs-tab', shellTab);
  }, [shellTab]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const session = await getSession();
        if (cancelled) return;
        if (!session.authenticated || !session.user) {
          const next = encodeURIComponent(window.location.pathname + window.location.search);
          navigate(`/signin?next=${next}`, { replace: true });
          return;
        }
        const resolvedIdx = Number.isInteger(session.authuser) ? session.authuser : 0;
        setUser(session.user);
        setAuthuser(resolvedIdx);
        setActiveSlot(session.activeId || null);
        setAccounts(session.accounts || []);
        syncMeBrowserUrl(resolvedIdx, { push: false });
        bindViewAccount(session.user, String(resolvedIdx));

        const initialSection = parseHashSection(window.location.hash);
        setActiveSection(initialSection);
        setShellTab(defaultShellTabForParent(initialSection));
        void loadSectionData(initialSection, session.user);
      } catch {
        if (!cancelled) {
          setBootError('Could not finish loading your Bansify Account.');
        }
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [loadSectionData, navigate]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const googleParam = params.get('google');
    if (googleParam === 'linked') {
      toast(
        params.get('notification') === 'failed'
          ? 'Google account connected, but the email alert could not be delivered.'
          : 'Google account connected.',
      );
      const clean = new URL(window.location.href);
      clean.searchParams.delete('google');
      clean.searchParams.delete('notification');
      history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
    } else if (googleParam === 'limit') {
      toast('This Google account is already connected to 5 Bansify Accounts (the maximum allowed).', 'error');
      const clean = new URL(window.location.href);
      clean.searchParams.delete('google');
      history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
    }
  }, [location.search]);

  const navigateSection = useCallback(
    (
      section: ParentSectionId,
      opts?: { shellTab?: ShellTabId; focus?: boolean; target?: string; dialog?: DialogKind },
    ) => {
      const nextShell = opts?.shellTab || defaultShellTabForParent(section);
      setActiveSection(section);
      setShellTab(nextShell);

      const url = new URL(window.location.href);
      if (url.hash !== `#${section}`) {
        url.hash = section;
        history.pushState(history.state, '', url.pathname + url.search + url.hash);
      }
      if (userRef.current) {
        void loadSectionData(section, userRef.current);
      }
      if (opts?.dialog) {
        setDialog(opts.dialog);
      }
      if (opts?.target) {
        window.setTimeout(() => {
          const node = document.getElementById(opts.target!);
          node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
      } else if (opts?.focus) {
        document.querySelector('.me-body')?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    },
    [loadSectionData],
  );

  const selectShellTab = useCallback(
    (tab: Exclude<ShellTabId, 'removed'>) => {
      const sec = findShellSection(tab);
      navigateSection(sec.parent, { shellTab: sec.id, focus: true });
    },
    [navigateSection],
  );

  const handleUserUpdated = useCallback((updated: UserProfile) => {
    setUser(updated);
    setAccounts((prev) =>
      prev.map((a) =>
        a.username === updated.username
          ? {
              ...a,
              firstName: updated.first_name || '',
              lastName: updated.last_name || '',
              first_name: updated.first_name || '',
              last_name: updated.last_name || '',
              avatar_url: updated.avatar_url || null,
            }
          : a,
      ),
    );
  }, []);

  const handleDataChanged = useCallback(() => {
    if (userRef.current) {
      void loadSectionData(activeSection, userRef.current, true);
    }
  }, [activeSection, loadSectionData]);

  const entitlements = useEntitlements(user?.id ?? null, authuser, user?.username);
  const entitlementsRef = useRef({ hasPlus: false, hasVerifiedBadge: false });
  entitlementsRef.current = {
    hasPlus: entitlements.hasPlus,
    hasVerifiedBadge: entitlements.hasVerifiedBadge,
  };

  const { switchAccountInPlace, openAccountSheet } = useAccountSwitch({
    userRef,
    authuserRef,
    accountsRef,
    entitlementsRef,
    activeSection,
    activeSlot,
    setUser,
    setAuthuser,
    setActiveSlot,
    setAccounts,
    setDialog,
    resetAllSectionData,
    loadSectionData,
    syncMeBrowserUrl,
    navigateSection,
  });

  useEffect(() => {
    const onPopOrHash = async () => {
      const nextSec = parseHashSection(window.location.hash);
      setActiveSection(nextSec);
      setShellTab(defaultShellTabForParent(nextSec));
      const rawIdx = parsePageAuthuser();
      if (rawIdx !== null) {
        const parsed = Number.parseInt(rawIdx, 10);
        if (!Number.isNaN(parsed) && parsed !== authuserRef.current) {
          const match = accountsRef.current.find((a) => a.authuser === parsed);
          if (match) {
            await switchAccountInPlace(match, false);
            return;
          }
          const session = await getSession().catch(() => null);
          if (session?.authenticated && session.user) {
            setUser(session.user);
            setAuthuser(session.authuser);
            setActiveSlot(session.activeId);
            setAccounts(session.accounts);
            bindViewAccount(session.user, String(session.authuser));
            void loadSectionData(nextSec, session.user, true);
          }
          return;
        }
      }
      if (userRef.current) void loadSectionData(nextSec, userRef.current);
    };
    window.addEventListener('popstate', onPopOrHash);
    window.addEventListener('hashchange', onPopOrHash);
    return () => {
      window.removeEventListener('popstate', onPopOrHash);
      window.removeEventListener('hashchange', onPopOrHash);
    };
  }, [loadSectionData, switchAccountInPlace]);

  if (bootError) {
    return (
      <div id="auth-loading" className="me-loading" role="status" data-nosnippet>
        <p style={{ fontWeight: 500, color: 'var(--text)' }}>{bootError}</p>
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <button
            type="button"
            className="btn btn-tonal"
            id="btn-retry-load"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
          <a className="btn btn-primary" href="/signin?next=%2Fu%2F0%2Fme">
            Sign in
          </a>
        </div>
      </div>
    );
  }

  if (!user) {
    return <DashboardSkeleton />;
  }

  return (
    <>
      <a
        className="skip-link"
        id="skip-to-content"
        href="#me-content"
        data-nosnippet
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('me-content')?.focus();
        }}
      >
        Skip to account settings
      </a>

      <ShellTopBarAndDock
        user={user}
        hasPlus={entitlements.hasPlus || entitlements.hasVerifiedBadge}
        onSelectShellTab={selectShellTab}
        onSelectParentSection={navigateSection}
        onOpenDialog={setDialog}
        onOpenAccountSheet={openAccountSheet}
      />

      <ShellNavPanel
        user={user}
        hasPlus={entitlements.hasPlus}
        hasVerifiedBadge={entitlements.hasVerifiedBadge}
        activeShellTab={shellTab}
        onSelectShellTab={selectShellTab}
        onOpenAccountSheet={openAccountSheet}
      />

      <div id="dash-root">
        <div className="me-body">
          <aside className="me-sidebar" id="me-sidebar" aria-label="Account navigation">
            <nav className="me-nav" id="me-nav" aria-label="Account sections">
              {VALID_PARENT_SECTIONS.map((secId) => (
                <button
                  key={secId}
                  type="button"
                  className={`me-nav-item${activeSection === secId ? ' active' : ''}`}
                  data-section={secId}
                  aria-current={activeSection === secId ? 'page' : undefined}
                  onClick={() => navigateSection(secId, { focus: true })}
                >
                  <Icon name={secId === 'security' ? 'shield_lock' : secId === 'data' ? 'database' : secId === 'people' ? 'group' : secId === 'personal' ? 'person' : secId} />
                  <span>{secId}</span>
                </button>
              ))}
            </nav>
          </aside>

          <main className="me-content" id="me-content" tabIndex={-1}>
            <ShellCardHeader
              user={user}
              hasVerifiedBadge={entitlements.hasVerifiedBadge}
              activeSection={activeSection}
              activeShellTab={shellTab}
              onOpenAccountSheet={openAccountSheet}
            />

            <div className="page-status" id="page-status" role="status" tabIndex={0} hidden />

            <HomeTab
              visible={activeSection === 'home'}
              user={user}
              hasPlus={entitlements.hasPlus}
              hasVerifiedBadge={entitlements.hasVerifiedBadge}
              activity={activity}
              activityError={activityError}
              onRetryActivity={() => fetchActivityData(true)}
              onNavigate={navigateSection}
            />

            <PersonalTab
              visible={activeSection === 'personal'}
              user={user}
              hasPlus={entitlements.hasPlus}
              hasVerifiedBadge={entitlements.hasVerifiedBadge}
              onOpenDialog={setDialog}
            />

            <SecurityTab
              visible={activeSection === 'security'}
              user={user}
              overview={securityOverview}
              sessions={sessions}
              sessionsError={sessionsError}
              sessionsLoading={sessionsLoading}
              activity={activity}
              activityError={activityError}
              appsSummaryCount={appsSummaryCount}
              appsSummaryError={appsSummaryError}
              onRetryOverview={() => void fetchSecurityOverview(user)}
              onRetrySessions={() => void fetchSessionsData()}
              onRetryActivity={() => void fetchActivityData(true)}
              onRefreshActivity={() => void fetchActivityData(true)}
              onRetryAppsSummary={() => void fetchAuthorizationsData(true)}
              onOpenDialog={setDialog}
              onNavigate={navigateSection}
            />

            <DataPrivacyTab
              visible={activeSection === 'data'}
              user={user}
              activity={activity}
              activityError={activityError}
              onRetryActivity={() => void fetchActivityData(true)}
              onRefreshActivity={() => void fetchActivityData(true)}
              onOpenDialog={setDialog}
            />

            <PeopleTab
              visible={activeSection === 'people'}
              user={user}
              authData={authData}
              authError={authError}
              onRetry={() => void fetchAuthorizationsData(true)}
            />

            <AppsTab
              visible={activeSection === 'apps'}
              authuser={authuser}
              authData={authData}
              authError={authError}
              onRetry={() => void fetchAuthorizationsData(true)}
              onOpenDialog={setDialog}
            />
          </main>
        </div>

        <footer className="footer">
          <div className="footer-inner container">
            <div className="flex items-center gap-2">
              <img src="/icon-192.png" alt="" style={{ width: 16, height: 16, borderRadius: 4 }} />
              <span>© 2026 Bansify · Bansify Accounts</span>
            </div>
            <div className="footer-links">
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              <a href={`https://${BANSIFY_CONFIG.APP_DOMAIN}`} target="_blank" rel="noopener">
                About
              </a>
            </div>
          </div>
        </footer>
      </div>

      {dialog && dialog.type === 'photo' && (
        <PhotoEditorDialog
          user={user}
          onClose={() => setDialog(null)}
          onUserUpdated={handleUserUpdated}
          onDataChanged={handleDataChanged}
        />
      )}

      {dialog &&
        ['name', 'dob', 'gender', 'recovery', 'disconnect-app'].includes(dialog.type) && (
          <ProfileDialogs
            dialog={dialog}
            user={user}
            onClose={() => setDialog(null)}
            onUserUpdated={handleUserUpdated}
            onDataChanged={handleDataChanged}
          />
        )}

      {dialog &&
        ['password', 'delete', 'session-signout', 'google-settings', 'sync-pin-set', 'sync-pin-change', 'sync-pin-reset'].includes(dialog.type) && (
          <SecurityDialogs
            dialog={dialog}
            user={user}
            onClose={() => setDialog(null)}
            onUserUpdated={handleUserUpdated}
            onDataChanged={handleDataChanged}
          />
        )}

      {dialog && dialog.type === 'settings' && (
        <SettingsDialog user={user} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
