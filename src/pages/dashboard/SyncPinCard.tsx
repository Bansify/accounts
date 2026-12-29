import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import {
  clearCachedSyncToken,
  formatCooldown,
  getSyncKeyStatus,
  onSyncPinStatusChanged,
  type SyncKeyStatus,
  type SyncPinApiError,
} from '../../lib/syncPinApi.ts';
import { captureView } from '../../lib/viewContext.ts';
import { DataFailureBox } from './DataFailureBox.tsx';
import { InlineTextSkeleton } from './Skeletons.tsx';
import type { DialogKind } from './shellConfig.ts';

interface SyncPinCardProps {
  user: UserProfile;
  onOpenDialog: (dialog: DialogKind) => void;
}

function remainingLockSeconds(status: SyncKeyStatus | null, nowMs: number): number {
  if (!status || status.permanentlyLocked) return 0;
  if (status.lockedUntil) {
    const endMs = Date.parse(status.lockedUntil);
    if (Number.isFinite(endMs)) {
      return Math.max(0, Math.ceil((endMs - nowMs) / 1000));
    }
  }
  return Math.max(0, Math.ceil(status.retryAfterSec || 0));
}

export function SyncPinCard({ user, onOpenDialog }: SyncPinCardProps) {
  const [status, setStatus] = useState<SyncKeyStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<SyncPinApiError | null>(null);
  const [cooldownEndMs, setCooldownEndMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadStatus = useCallback(async () => {
    const valid = captureView();
    setLoading(true);
    setLoadError(null);
    const res = await getSyncKeyStatus(user.id);
    if (!valid()) return;
    setLoading(false);
    if (!res.ok || !res.data) {
      setLoadError(res.error);
      return;
    }
    setStatus(res.data);
    const secs = remainingLockSeconds(res.data, Date.now());
    setCooldownEndMs(secs > 0 ? Date.now() + secs * 1000 : null);
    setNowMs(Date.now());
  }, [user.id]);

  useEffect(() => {
    clearCachedSyncToken();
    void loadStatus();
    const unsub = onSyncPinStatusChanged(() => {
      void loadStatus();
    });
    return () => {
      unsub();
    };
  }, [loadStatus]);

  const cooldownSec = cooldownEndMs ? Math.max(0, Math.ceil((cooldownEndMs - nowMs) / 1000)) : 0;

  useEffect(() => {
    if (!cooldownEndMs || cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (nextNow >= cooldownEndMs) {
        setCooldownEndMs(null);
        void loadStatus();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownEndMs, cooldownSec, loadStatus]);

  const exists = status?.exists === true;
  const permanentlyLocked = status?.permanentlyLocked === true;
  const coolingDown = !permanentlyLocked && cooldownSec > 0;

  let badgeLabel = 'Not set';
  let badgeClass = 'tag';
  if (permanentlyLocked) {
    badgeLabel = 'Locked';
    badgeClass = 'tag';
  } else if (coolingDown) {
    badgeLabel = 'Cooling down';
    badgeClass = 'tag';
  } else if (exists) {
    badgeLabel = 'Active';
    badgeClass = 'tag tag-accent';
  }

  return (
    <div className="card" id="sync-pin-card" data-shell-tab="security">
      <div className="card-header-row">
        <div>
          <div className="card-title">
            <Icon name="lock" /> Encryption Sync PIN{' '}
            {!loading && !loadError && (
              <span
                id="sync-pin-status-badge"
                className={badgeClass}
                style={
                  permanentlyLocked
                    ? { background: 'var(--error-bg)', color: 'var(--error)' }
                    : coolingDown
                      ? { background: 'var(--warning-bg)', color: 'var(--warning)' }
                      : undefined
                }
              >
                {badgeLabel}
              </span>
            )}
          </div>
          <div className="card-subtitle">
            Optional 6-digit PIN protecting cloud-synced Browser passwords and autofills. Browsing
            history is never synced.
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-muted">
          <InlineTextSkeleton width="280px" />
        </div>
      ) : loadError ? (
        <DataFailureBox message={loadError.message} onRetry={() => void loadStatus()} />
      ) : (
        <>
          {status?.pepperProtected && (
            <p className="hint" id="sync-pin-pepper-note" style={{ marginBottom: 12 }}>
              End-to-end encrypted with your 6-digit Sync PIN, 10-attempt lockout, and server-side
              secret protection.
            </p>
          )}

          {permanentlyLocked && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 12 }}>
              This Sync vault is permanently locked after too many wrong attempts. Reset the vault
              to create a new 6-digit Sync PIN.
            </div>
          )}

          {coolingDown && (
            <div
              className="alert"
              role="status"
              id="sync-pin-cooldown"
              style={{
                marginBottom: 12,
                background: 'var(--warning-bg)',
                color: 'var(--warning)',
                border: '1px solid var(--border)',
              }}
            >
              Too many wrong attempts. Try again in <strong>{formatCooldown(cooldownSec)}</strong>.
            </div>
          )}

          {exists && !permanentlyLocked && status && status.failedAttempts > 0 && (
            <p className="hint" style={{ marginBottom: 12 }}>
              {status.attemptsRemaining} attempt{status.attemptsRemaining === 1 ? '' : 's'} remaining
              before lockout.
            </p>
          )}

          <div className="flex flex-wrap gap-2" style={{ marginTop: 4 }}>
            {!exists ? (
              <button
                type="button"
                className="btn btn-primary"
                id="btn-sync-pin-set"
                onClick={() => onOpenDialog({ type: 'sync-pin-set' })}
              >
                Set PIN
              </button>
            ) : (
              <>
                {!permanentlyLocked && (
                  <button
                    type="button"
                    className="btn btn-tonal"
                    id="btn-sync-pin-change"
                    disabled={coolingDown}
                    onClick={() => onOpenDialog({ type: 'sync-pin-change', status })}
                  >
                    Change PIN
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-danger-text"
                  id="btn-sync-pin-reset"
                  onClick={() => onOpenDialog({ type: 'sync-pin-reset' })}
                >
                  Forgot / Reset Vault
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
