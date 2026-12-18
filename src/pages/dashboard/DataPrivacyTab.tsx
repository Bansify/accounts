import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { buildAuthHeaders, refreshOnce } from '../../lib/api.ts';
import { formatBytes, toast } from '../../lib/common.ts';
import { apiUrl } from '../../lib/config.ts';
import { storageSummary } from '../../lib/homeSummary.ts';
import type { ActivityEntry } from '../../lib/store.ts';
import { captureView } from '../../lib/viewContext.ts';
import { ActivityListView } from './ActivityListView.tsx';
import type { DialogKind } from './shellConfig.ts';

interface DataPrivacyTabProps {
  visible: boolean;
  user: UserProfile;
  activity: ActivityEntry[] | null;
  activityError: boolean;
  onRetryActivity: () => Promise<void> | void;
  onRefreshActivity: () => Promise<void> | void;
  onOpenDialog: (dialog: DialogKind) => void;
}

export function DataPrivacyTab({
  visible,
  user,
  activity,
  activityError,
  onRetryActivity,
  onRefreshActivity,
  onOpenDialog,
}: DataPrivacyTabProps) {
  const [exporting, setExporting] = useState(false);
  const { used, limit, percent } = storageSummary(user);
  const storageLabel =
    used !== null && limit !== null
      ? `${formatBytes(used)} of ${formatBytes(limit)} used`
      : 'Storage usage unavailable';

  async function handleExportData() {
    if (exporting) return;
    const valid = captureView();
    setExporting(true);
    try {
      const options: RequestInit = { credentials: 'include', headers: buildAuthHeaders() };
      let response = await fetch(apiUrl('/auth/export'), options);
      if (!valid()) return;
      if (response.status === 401 && (await refreshOnce())) {
        if (!valid()) return;
        response = await fetch(apiUrl('/auth/export'), options);
      }
      if (!valid()) return;
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || 'Export could not be prepared. Try again.');
      }
      const blob = await response.blob();
      if (!valid()) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'bansify-account-data.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Accounts JSON download prepared. Check your browser downloads; keep the file private.');
    } catch (error) {
      if (valid()) {
        const msg =
          error instanceof Error ? error.message : 'Export failed. Use Download to retry.';
        toast(msg, 'error');
      }
    } finally {
      if (valid()) setExporting(false);
    }
  }

  return (
    <section className={`me-section${visible ? '' : ' hidden'}`} id="section-data">
      <div className="me-section-label">Data &amp; customisation</div>
      <h1 className="me-section-title">Data &amp; privacy</h1>

      <div className="card" data-shell-tab="data">
        <div className="card-header-row">
          <div>
            <div className="card-title">
              <Icon name="download" /> Export your data
            </div>
            <div className="card-subtitle">
              Accounts-only JSON: profile, session records, app grants and up to 100 recent activity
              records. Not Mail messages, Drive files, other-service content or sign-in secrets.
              Keep the download private.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-tonal"
            id="btn-export"
            disabled={exporting}
            aria-busy={exporting ? 'true' : undefined}
            onClick={handleExportData}
          >
            {exporting ? 'Preparing download…' : 'Download Accounts JSON'}
          </button>
        </div>
      </div>

      <div className="card" id="dp-storage-card" data-shell-tab="storage">
        <div className="card-title">
          <Icon name="cloud" /> Your Bansify data
        </div>
        <div className="card-subtitle">
          Account quota snapshot. The measurement time is not provided; Mail and Drive usage may
          update separately.
        </div>
        <div className="storage-bar" role="img" aria-label={storageLabel}>
          <div className="storage-fill" id="dp-storage-fill" style={{ width: `${percent}%` }} />
        </div>
        <div className="flex justify-between text-xs text-muted">
          <span id="dp-storage-used">
            {used === null ? 'Usage unavailable' : `${formatBytes(used)} used`}
          </span>
          <span id="dp-storage-limit">
            {limit === null ? 'Limit unavailable' : `${formatBytes(limit)} total`}
          </span>
        </div>
      </div>

      <div className="card" data-shell-tab="activity">
        <div className="card-title">
          <Icon name="history" /> Recent activity
        </div>
        <div className="card-subtitle">
          Review recent retained Accounts events. Dates show your browser’s local timezone.
        </div>
        <div className="activity-list" id="dp-activity">
          <ActivityListView
            boxId="dp-activity"
            rows={activity}
            error={activityError}
            onRetry={onRetryActivity}
            onRefresh={onRefreshActivity}
          />
        </div>
      </div>

      <div className="card card-danger" data-shell-tab="data">
        <div className="card-title">
          <Icon name="warning" /> Delete your Bansify Account
        </div>
        <div className="card-subtitle">
          Permanently delete this Accounts identity and its sign-in/session/grant records. Other
          services keep separate data; manage their content and backups first. Export Accounts data
          before continuing.
        </div>
        <button
          type="button"
          className="btn btn-danger"
          id="btn-open-delete"
          onClick={() => onOpenDialog({ type: 'delete' })}
        >
          Delete your account
        </button>
      </div>
    </section>
  );
}
