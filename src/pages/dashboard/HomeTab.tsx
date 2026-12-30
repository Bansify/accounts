import { Icon } from '../../components/Icon.tsx';
import { VerifiedTick } from '../../components/VerifiedTick.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { formatBytes, formatDate, toast } from '../../lib/common.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { homeRecommendations, storageSummary } from '../../lib/homeSummary.ts';
import type { ActivityEntry } from '../../lib/store.ts';
import { ActivityRowItem } from './ActivityListView.tsx';
import { AvatarView } from './AvatarView.tsx';
import { DataFailureBox } from './DataFailureBox.tsx';
import { ActivityRowsSkeleton } from './Skeletons.tsx';
import type { DialogKind, ParentSectionId, ShellTabId } from './shellConfig.ts';

interface HomeTabProps {
  visible: boolean;
  user: UserProfile;
  hasPlus?: boolean;
  hasVerifiedBadge?: boolean;
  activity: ActivityEntry[] | null;
  activityError: boolean;
  onRetryActivity: () => Promise<void> | void;
  onNavigate: (
    section: ParentSectionId,
    opts?: { shellTab?: ShellTabId; target?: string; dialog?: DialogKind },
  ) => void;
}

export function HomeTab({
  visible,
  user,
  hasPlus = false,
  hasVerifiedBadge = false,
  activity,
  activityError,
  onRetryActivity,
  onNavigate,
}: HomeTabProps) {
  const email = bansifyEmail(user.username);
  const issues = homeRecommendations(user);
  const { used, limit, percent } = storageSummary(user);
  const storageLabel =
    used !== null && limit !== null
      ? `${formatBytes(used)} of ${formatBytes(limit)} used`
      : 'Storage usage unavailable';

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(email);
      toast('Account email copied');
    } catch {
      const node = document.getElementById('home-email');
      if (node) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      toast('Select and copy your account email address');
    }
  }

  return (
    <section className={`me-section${visible ? '' : ' hidden'}`} id="section-home">
      <div className="dash-header" data-shell-tab="home">
        <AvatarView user={user} className="avatar xl" id="home-avatar" plusRing={hasPlus || hasVerifiedBadge} />
        <div>
          <h1 className="dash-title bs-name-with-tick" id="home-name">
            <span>Welcome, {user.first_name || user.username}</span>
            {hasVerifiedBadge && <VerifiedTick size={22} />}
          </h1>
          <div className="email-chip">
            <span id="home-email" className="mono">
              {email}
            </span>
            <button
              type="button"
              className="copy-email"
              id="btn-copy-email"
              aria-label="Copy account email address"
              title="Copy email address"
              onClick={handleCopyEmail}
            >
              <Icon name="content_copy" />
            </button>
          </div>
        </div>
      </div>

      <div className="card" data-shell-tab="home">
        <div className="card-header-row">
          <div>
            <div className="card-title">
              <Icon name="shield_lock" /> Security checkup
            </div>
            <div className="card-subtitle" id="home-security-sub">
              {issues.length
                ? 'Options to help you keep access to your account.'
                : 'Review your sign-in methods, recovery options and devices.'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-tonal"
            data-goto-section="security"
            data-goto-shell="security"
            onClick={() => onNavigate('security', { shellTab: 'security' })}
          >
            Review
          </button>
        </div>
        <div id="home-security-issues" className="text-sm text-muted">
          {issues.map((item) => (
            <div className="home-recommendation" key={item.title}>
              <div>
                <strong>{item.title}</strong>
                <p>{item.detail}</p>
              </div>
              <button
                type="button"
                className="btn btn-text"
                data-home-action=""
                onClick={() =>
                  onNavigate('security', {
                    shellTab: 'security',
                    target: item.target,
                    dialog: { type: item.dialog },
                  })
                }
              >
                {item.action}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card" data-shell-tab="home">
        <div className="card-title">Quick access</div>
        <div className="card-subtitle">Common settings for your Bansify Account.</div>
        <div className="quick-grid">
          <button
            type="button"
            className="quick-item"
            data-goto-section="personal"
            data-goto-shell="personal"
            onClick={() => onNavigate('personal', { shellTab: 'personal' })}
          >
            <span className="setting-icon">
              <Icon name="person" />
            </span>
            <span>
              Profile
              <span className="quick-item-sub">Photo, name, email and recovery contact</span>
            </span>
          </button>

          <button
            type="button"
            className="quick-item"
            data-goto-section="security"
            data-goto-shell="security"
            onClick={() => onNavigate('security', { shellTab: 'security' })}
          >
            <span className="setting-icon">
              <Icon name="shield_lock" />
            </span>
            <span>
              Security
              <span className="quick-item-sub">Password, Google sign-in and devices</span>
            </span>
          </button>

          <button
            type="button"
            className="quick-item"
            data-goto-section="data"
            data-goto-shell="activity"
            onClick={() => onNavigate('data', { shellTab: 'activity', target: 'dp-activity' })}
          >
            <span className="setting-icon">
              <Icon name="history" />
            </span>
            <span>
              Activity
              <span className="quick-item-sub">Recent sign-ins and account events</span>
            </span>
          </button>

          <button
            type="button"
            className="quick-item"
            data-goto-section="data"
            data-goto-shell="data"
            onClick={() =>
              onNavigate('data', { shellTab: 'data', target: 'dp-storage-card' })
            }
          >
            <span className="setting-icon">
              <Icon name="cloud" />
            </span>
            <span>
              Storage &amp; Data
              <span className="quick-item-sub">Quota, data export and account deletion</span>
            </span>
          </button>
        </div>
      </div>

      <div className="card storage-summary" data-shell-tab="home">
        <div className="card-header-row">
          <div className="card-title">
            <Icon name="cloud" /> Storage
          </div>
          <button
            type="button"
            className="btn btn-text"
            data-goto-section="data"
            data-goto-shell="data"
            onClick={() =>
              onNavigate('data', { shellTab: 'data', target: 'dp-storage-card' })
            }
          >
            Details
          </button>
        </div>
        <div className="card-subtitle">Shared across Bansify Drive &amp; Mail.</div>
        <div className="storage-bar" role="img" aria-label={storageLabel}>
          <div className="storage-fill" id="home-storage-fill" style={{ width: `${percent}%` }} />
        </div>
        <div className="flex justify-between text-xs text-muted">
          <span id="home-storage-used">
            {used === null ? 'Usage unavailable' : `${formatBytes(used)} used`}
          </span>
          <span id="home-storage-limit">
            {limit === null ? 'Limit unavailable' : `${formatBytes(limit)} total`}
          </span>
        </div>
      </div>

      <div className="card" data-shell-tab="home">
        <div className="card-header-row">
          <div className="card-title">
            <Icon name="history" /> Recent activity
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
        <div className="activity-list" id="home-activity">
          {activityError ? (
            <DataFailureBox onRetry={onRetryActivity} />
          ) : activity === null ? (
            <ActivityRowsSkeleton count={3} />
          ) : activity.length === 0 ? (
            <div className="text-muted text-sm">No recent activity yet.</div>
          ) : (
            activity.slice(0, 3).map((row, idx) => (
              <ActivityRowItem key={`${row.created_at || idx}-${idx}`} row={row} />
            ))
          )}
        </div>
      </div>

      <details className="account-details" data-shell-tab="home" open>
        <summary>
          <Icon name="badge" />
          <span>Account details</span>
        </summary>
        <div className="stat-grid">
          <div className="stat">
            <div className="stat-label">Account email</div>
            <div className="stat-value mono" id="home-stat-email">
              {email}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Username</div>
            <div className="stat-value mono" id="home-stat-username">
              @{user.username}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Member since</div>
            <div className="stat-value" id="home-stat-created">
              {user.created_at ? formatDate(user.created_at) : '-'}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
