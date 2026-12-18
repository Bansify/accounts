import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { fullDate, localDay } from '../../lib/displayData.ts';
import type { ActivityEntry } from '../../lib/store.ts';
import { DataFailureBox } from './DataFailureBox.tsx';
import { ActivityRowsSkeleton } from './Skeletons.tsx';

export const SECURITY_TYPES = [
  'signin',
  'signout',
  'signup',
  'password_change',
  'password_reset',
  'session_revoked',
  'google_method_added',
  'google_method_removed',
  'mfa_enabled',
  'mfa_disabled',
  'mfa_codes_regenerated',
  'recovery_email_verified',
  'passkey_added',
  'passkey_removed',
];

const ACTIVITY_META: Record<string, [string, string]> = {
  signup: ['person_add', 'Account created'],
  signin: ['login', 'Signed in'],
  signout: ['logout', 'Signed out'],
  password_change: ['password', 'Password changed'],
  password_reset: ['lock_reset', 'Password reset'],
  profile_update: ['edit', 'Profile updated'],
  avatar_update: ['photo_camera', 'Photo updated'],
  session_revoked: ['devices', 'Session signed out'],
  app_authorized: ['apps', 'App connected'],
  app_revoked: ['link_off', 'App disconnected'],
  google_method_added: ['account_circle', 'Google method added'],
  google_method_removed: ['link_off', 'Google method removed'],
  mfa_enabled: ['shield_lock', 'Authenticator enabled'],
  mfa_disabled: ['shield_lock', 'Authenticator disabled'],
  mfa_codes_regenerated: ['key', 'Recovery codes replaced'],
  recovery_email_verified: ['mark_email_read', 'Recovery email verified'],
  passkey_added: ['key', 'Passkey added'],
  passkey_removed: ['key', 'Passkey removed'],
};

export function activityCategory(type?: string): 'sessions' | 'apps' | 'profile' | 'security' {
  if (type && ['signin', 'signout', 'session_revoked'].includes(type)) return 'sessions';
  if (type && ['app_authorized', 'app_revoked'].includes(type)) return 'apps';
  if (type && ['profile_update', 'avatar_update'].includes(type)) return 'profile';
  return 'security';
}

export function ActivityRowItem({ row }: { row: ActivityEntry }) {
  const [icon, label] = ACTIVITY_META[row.type || ''] || ['history', 'Account activity'];
  const validIso = row.created_at && !Number.isNaN(Date.parse(row.created_at));
  return (
    <div className="activity-item">
      <span className="activity-icon">
        <Icon name={icon} />
      </span>
      <div>
        <div className="activity-title">{row.title || label}</div>
        {row.detail && <div className="activity-detail">{row.detail}</div>}
        <time className="activity-time" dateTime={validIso ? row.created_at : undefined}>
          {fullDate(row.created_at)}
        </time>
      </div>
    </div>
  );
}

interface ActivityListViewProps {
  boxId: string;
  rows: ActivityEntry[] | null;
  error: boolean;
  emptyNotice?: string;
  onRetry: () => Promise<void> | void;
  onRefresh: () => Promise<void> | void;
}

export function ActivityListView({
  boxId,
  rows,
  error,
  emptyNotice,
  onRetry,
  onRefresh,
}: ActivityListViewProps) {
  const [filter, setFilter] = useState<'all' | 'sessions' | 'security' | 'profile' | 'apps'>('all');
  const [limit, setLimit] = useState(10);

  if (error) {
    return <DataFailureBox onRetry={onRetry} />;
  }

  if (rows === null) {
    return emptyNotice ? (
      <div className="text-muted text-sm">{emptyNotice}</div>
    ) : (
      <ActivityRowsSkeleton count={4} />
    );
  }

  const sorted = [...rows].sort(
    (a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0),
  );
  const filtered = sorted.filter((row) => filter === 'all' || activityCategory(row.type) === filter);
  const page = filtered.slice(0, limit);

  let previousDay = '';

  return (
    <>
      <div className="activity-controls">
        <label htmlFor={`${boxId}-filter`}>Filter activity</label>
        <select
          className="input"
          id={`${boxId}-filter`}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as typeof filter);
            setLimit(10);
          }}
        >
          <option value="all">All returned events</option>
          <option value="sessions">Sign-ins and sessions</option>
          <option value="security">Security methods</option>
          <option value="profile">Profile updates</option>
          <option value="apps">Connected apps</option>
        </select>
        <button
          type="button"
          className="btn btn-text"
          id={`${boxId}-refresh`}
          onClick={() => {
            void onRefresh();
          }}
        >
          Refresh
        </button>
      </div>
      <p className="text-sm text-muted">
        Dates use your browser timezone. Up to 30 recent retained events are returned; this is not a
        complete lifetime history.
      </p>
      <p className="text-sm" id={`${boxId}-count`} role="status">
        Showing {page.length} of {filtered.length} matching retained events.
      </p>
      <div id={`${boxId}-rows`}>
        {page.length === 0 ? (
          <p className="text-muted">
            {sorted.length ? 'No retained events match this filter.' : 'No recent activity yet.'}
          </p>
        ) : (
          page.map((row, idx) => {
            const day = localDay(row.created_at);
            const showHeading = day !== previousDay;
            previousDay = day;
            return (
              <div key={`${row.created_at || idx}-${row.type || idx}-${idx}`}>
                {showHeading && <h2 className="activity-day">{day}</h2>}
                <ActivityRowItem row={row} />
              </div>
            );
          })
        )}
      </div>
      <button
        type="button"
        className="btn btn-tonal"
        id={`${boxId}-more`}
        hidden={limit >= filtered.length}
        onClick={() => setLimit((prev) => prev + 10)}
      >
        Show more retained events
      </button>
    </>
  );
}
