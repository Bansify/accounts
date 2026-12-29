import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { api } from '../../lib/api.ts';
import type { UserProfile } from '../../lib/accounts.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { fullDate, orderSessions } from '../../lib/displayData.ts';
import type { SessionRowLike } from '../../lib/displayData.ts';
import type { ActivityEntry } from '../../lib/store.ts';
import { ActivityListView, SECURITY_TYPES } from './ActivityListView.tsx';
import { DataFailureBox } from './DataFailureBox.tsx';
import {
  DeviceRowsSkeleton,
  InlineTextSkeleton,
  OverviewReadinessSkeleton,
} from './Skeletons.tsx';
import { SyncPinCard } from './SyncPinCard.tsx';
import type { DialogKind, ParentSectionId, ShellTabId } from './shellConfig.ts';

export interface SecurityOverviewState {
  loading: boolean;
  googleText: string;
  recoverySummary: string;
  hasPartialFailure: boolean;
}

interface SecurityTabProps {
  visible: boolean;
  user: UserProfile;
  overview: SecurityOverviewState;
  sessions: SessionRowLike[] | null;
  sessionsError: boolean;
  sessionsLoading: boolean;
  activity: ActivityEntry[] | null;
  activityError: boolean;
  appsSummaryCount: number | null;
  appsSummaryError: boolean;
  onRetryOverview: () => void;
  onRetrySessions: () => void;
  onRetryActivity: () => void;
  onRefreshActivity: () => void;
  onRetryAppsSummary: () => void;
  onOpenDialog: (dialog: DialogKind) => void;
  onNavigate: (
    section: ParentSectionId,
    opts?: { shellTab?: ShellTabId; target?: string },
  ) => void;
}

function PasswordResetAction({ user, onOpenDialog }: { user: UserProfile; onOpenDialog: (dialog: DialogKind) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const eligible = user.has_password !== false && user.recovery_email_verified === true;

  async function handleClick() {
    if (busy) return;
    if (user.has_password === false) {
      onOpenDialog({ type: 'password' });
      return;
    }
    if (user.recovery_email_verified !== true) {
      onOpenDialog({ type: 'recovery' });
      return;
    }
    await sendResetLink();
  }

  async function sendResetLink() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      const result = await api.post('/auth/forgot-password', { username: user.username });
      if (!result.ok) {
        setError(result.error || 'Could not request a reset link. Please try again.');
        return;
      }
      setMessage('If this account is eligible, a reset link was sent to its verified recovery email.');
    } catch {
      setError('Could not reach Accounts. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="security-reset-action">
      <button type="button" className="btn btn-tonal security-reset-button" disabled={busy} onClick={handleClick}>
        {busy ? 'Sending reset link…' : user.has_password === false
          ? 'Add a password to enable recovery'
          : user.recovery_email_verified !== true
            ? 'Set up recovery email to reset password'
            : 'Forgot password? Send reset link'}
      </button>
      {!eligible && <p className="hint">{user.has_password === false
        ? 'Add a password first. Google-only accounts do not use password reset.'
        : 'Add and verify a recovery email before requesting a reset link.'}</p>}
      {message && <p role="status" className="hint">{message}</p>}
      {error && <p role="alert" className="auth-field-error-note">{error}</p>}
    </div>
  );
}

export function SecurityTab({
  visible,
  user,
  overview,
  sessions,
  sessionsError,
  sessionsLoading,
  activity,
  activityError,
  appsSummaryCount,
  appsSummaryError,
  onRetryOverview,
  onRetrySessions,
  onRetryActivity,
  onRefreshActivity,
  onRetryAppsSummary,
  onOpenDialog,
  onNavigate,
}: SecurityTabProps) {
  const email = bansifyEmail(user.username);
  const recoveryStatusText = !user.recovery_email
    ? ''
    : user.recovery_email_verified === true
      ? 'Verified'
      : user.recovery_email_verified === false
        ? 'Not verified'
        : 'Verification status unavailable';

  const orderedSessions = sessions ? orderSessions(sessions) : [];
  const hasOtherSessions = orderedSessions.some((s) => !s.is_current);
  const securityEvents = activity
    ? activity.filter((row) => SECURITY_TYPES.includes(row.type || ''))
    : null;

  return (
    <section className={`me-section${visible ? '' : ' hidden'}`} id="section-security">
      <div className="me-section-label">Sign in &amp; safety</div>
      <h1 className="me-section-title">Security</h1>
      <p className="card-subtitle" id="security-account-context" data-shell-tab="security">
        Settings for {email}. Changes affect this account, not other signed-in accounts.
      </p>

      <div className="card" data-shell-tab="security">
        <div className="card-title">Backup access</div>
        <div id="security-readiness" className="text-sm text-muted">
          {overview.loading ? (
            <OverviewReadinessSkeleton />
          ) : (
            <>
              <p>
                {overview.recoverySummary}. Review the recovery and sign-in methods you can
                actually access.
              </p>
              {overview.hasPartialFailure && (
                <>
                  <p role="alert">Some security information could not be loaded.</p>
                  <button
                    type="button"
                    className="btn btn-tonal"
                    id="btn-retry-security"
                    onClick={onRetryOverview}
                  >
                    Retry security summary
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div className="card" data-shell-tab="security">
        <div className="card-title">
          <Icon name="key" /> How you sign in
        </div>
        <div className="card-subtitle">Make sure you can always access your Bansify Account.</div>
        <div id="alert-password" className="alert alert-error hidden" style={{ marginBottom: 10 }} />

        <button
          type="button"
          className="setting-row"
          data-dialog="password"
          onClick={() => onOpenDialog({ type: 'password' })}
        >
          <span className="setting-icon">
            <Icon name="password" />
          </span>
          <span className="setting-main">
            <span className="setting-label">
              {user.has_password === false ? 'Add password' : 'Change password'}
            </span>
            <span className="setting-value">
              {user.has_password === false ? (
                'No password added. Use your connected Google account to sign in.'
              ) : (
                <>
                  Last recorded change:{' '}
                  <span id="sec-pw-last">{fullDate(user.password_changed_at)}</span>
                </>
              )}
            </span>
          </span>
          <Icon name="chevron_right" className="msym setting-chevron" />
        </button>
        <PasswordResetAction user={user} onOpenDialog={onOpenDialog} />

        <button
          type="button"
          className="setting-row"
          id="btn-google-settings"
          onClick={() => onOpenDialog({ type: 'google-settings' })}
        >
          <span className="setting-icon">
            <Icon name="login" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Google sign-in</span>
            <span className="setting-value" id="sec-google-count">
              {overview.loading ? <InlineTextSkeleton width="170px" /> : overview.googleText}
            </span>
          </span>
          <Icon name="chevron_right" className="msym setting-chevron" />
        </button>

        <button
          type="button"
          className="setting-row"
          data-dialog="recovery"
          onClick={() => onOpenDialog({ type: 'recovery' })}
        >
          <span className="setting-icon">
            <Icon name="mark_email_read" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Recovery email</span>
            <span className="setting-value" id="sec-recovery">
              {user.recovery_email || 'Not set'}
            </span>
            <span className="setting-value" id="sec-recovery-status">
              {recoveryStatusText}
            </span>
          </span>
          <Icon name="chevron_right" className="msym setting-chevron" />
        </button>
      </div>

      <SyncPinCard user={user} onOpenDialog={onOpenDialog} />

      <div className="card" data-shell-tab="security">
        <div className="card-header-row">
          <div>
            <div className="card-title">
              <Icon name="devices" /> Your devices
            </div>
            <div className="card-subtitle">
              A browser or app may create multiple sessions on the same device. Times use your
              browser timezone.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-danger-text"
            id="btn-revoke-others"
            disabled={!hasOtherSessions}
            onClick={() => onOpenDialog({ type: 'session-signout', session: null })}
          >
            Sign out other sessions
          </button>
        </div>

        <div
          className="device-list"
          id="device-list"
          aria-busy={sessionsLoading ? 'true' : undefined}
        >
          {sessionsError ? (
            <DataFailureBox onRetry={onRetrySessions} />
          ) : sessions === null ? (
            <DeviceRowsSkeleton count={2} />
          ) : orderedSessions.length === 0 ? (
            <p>No active sessions were returned. Reload to confirm your sign-in status.</p>
          ) : (
            orderedSessions.map((session, idx) => {
              const isMobile = /mobile|android|ios/i.test(
                `${session.device_name || ''} ${session.os || ''}`,
              );
              return (
                <div
                  key={session.id || idx}
                  className={`device${session.is_current ? ' current-session' : ''}`}
                >
                  <div className="device-info">
                    <div className="device-icon">
                      <Icon name={isMobile ? 'smartphone' : 'laptop'} />
                    </div>
                    <div>
                      <div className="device-name">
                        {session.device_name || 'Unnamed session'}{' '}
                        {session.is_current && (
                          <span className="tag tag-accent">This session</span>
                        )}
                      </div>
                      <div className="device-meta">
                        {session.browser || 'Browser unavailable'} ·{' '}
                        {session.os || 'OS unavailable'}
                      </div>
                      <div className="device-meta">Started: {fullDate(session.created_at)}</div>
                      <div className="device-meta">
                        Last active: {fullDate(session.last_active)}
                      </div>
                    </div>
                  </div>
                  {!session.is_current && (
                    <button
                      type="button"
                      className="btn btn-text"
                      data-session-id={session.id || ''}
                      onClick={() => onOpenDialog({ type: 'session-signout', session })}
                    >
                      Sign out session
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card" data-shell-tab="removed">
        <div className="card-header-row">
          <div className="card-title">
            <Icon name="history" /> Recent security activity
          </div>
          <button
            type="button"
            className="btn btn-text"
            data-goto-section="data"
            data-goto-shell="activity"
            onClick={() => onNavigate('data', { shellTab: 'activity', target: 'dp-activity' })}
          >
            See all
          </button>
        </div>
        <div className="card-subtitle">
          Review recent sign-ins and security updates on your account.
        </div>
        <div className="activity-list" id="sec-activity">
          <ActivityListView
            boxId="sec-activity"
            rows={securityEvents}
            error={activityError}
            onRetry={onRetryActivity}
            onRefresh={onRefreshActivity}
          />
        </div>
      </div>

      <div className="card" data-shell-tab="removed">
        <div className="card-header-row">
          <div>
            <div className="card-title">
              <Icon name="apps" /> Signing in with other sites
            </div>
            <div className="card-subtitle">Apps and services connected to your Bansify Account.</div>
          </div>
          <button
            type="button"
            className="btn btn-tonal"
            data-goto-section="apps"
            onClick={() => onNavigate('apps')}
          >
            Manage
          </button>
        </div>
        <div id="sec-apps-summary" className="text-sm text-muted">
          {appsSummaryError ? (
            <DataFailureBox onRetry={onRetryAppsSummary} />
          ) : appsSummaryCount === null ? (
            <InlineTextSkeleton width="260px" />
          ) : (
            `${appsSummaryCount} optional app grant${appsSummaryCount === 1 ? '' : 's'}. Review permissions and disconnect effects in Connected apps.`
          )}
        </div>
      </div>
    </section>
  );
}
