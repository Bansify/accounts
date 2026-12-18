import { useEffect, useState } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { formatDate, toast } from '../../lib/common.ts';
import { googleApi } from '../../lib/googleAuth.ts';
import { captureView } from '../../lib/viewContext.ts';
import { CredentialField, securityPost } from './DialogField.tsx';
import { ModalFrame } from './ModalFrame.tsx';

interface GoogleLinkRow {
  id: string;
  email: string;
  created_at?: string;
  is_recovery?: boolean;
}

export function GoogleSettingsDialog({
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: {
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onDataChanged: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [links, setLinks] = useState<GoogleLinkRow[]>([]);
  const [limit, setLimit] = useState(1);
  const [passwordSet, setPasswordSet] = useState(user.has_password !== false);
  const [available, setAvailable] = useState(false);

  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<GoogleLinkRow | null>(null);

  async function loadLinks() {
    const valid = captureView();
    setLoading(true);
    setLoadFailed(false);
    setError('');
    setPendingRemove(null);
    const [loaded, provider] = await Promise.all([googleApi('links'), googleApi('config')]);
    if (!valid()) return;
    if (!loaded.ok || !Array.isArray(loaded.data?.links)) {
      setLoading(false);
      setLoadFailed(true);
      return;
    }
    if (loaded.data.user_id !== user.id) {
      toast('The selected account changed. Please reopen Google settings.', 'error');
      onClose();
      return;
    }
    setLinks(loaded.data.links);
    setLimit(Number(loaded.data.limit) || 1);
    setPasswordSet(loaded.data.has_password !== false);
    setAvailable(provider.ok && provider.data?.enabled === true);
    setLoading(false);
  }

  useEffect(() => {
    void loadLinks();
  }, [user.id]);

  const accountForProof: UserProfile = { ...user, has_password: passwordSet };

  async function handleConnectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || links.length >= limit || !available) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const result = await securityPost<{ url?: string }>(
        '/auth/google/start',
        { purpose: 'link', expected_user_id: user.id, current_password: password },
        accountForProof,
      );
      if (!valid()) return;
      if (!result.ok || !result.data?.url) {
        setError(result.error || 'Could not add Google account.');
        return;
      }
      location.assign(result.data.url);
    } finally {
      if (valid()) setBusy(false);
    }
  }

  async function handleConfirmRemove() {
    if (!pendingRemove || busy) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const result = await securityPost<{ user?: UserProfile; notification_sent?: boolean }>(
        '/auth/google/unlink',
        { id: pendingRemove.id, expected_user_id: user.id, current_password: password },
        accountForProof,
      );
      if (!valid()) return;
      if (!result.ok) {
        setError(result.error || 'Could not remove Google account.');
        return;
      }
      if (result.data?.user) onUserUpdated(result.data.user);
      onDataChanged();
      toast(
        result.data?.notification_sent
          ? 'Google account removed. Other sessions signed out.'
          : 'Google account removed. Other sessions signed out, but the email alert could not be delivered.',
      );
      await loadLinks();
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Google account"
      sub={
        loading || loadFailed
          ? 'Manage settings for the selected account.'
          : 'Connect one Google account to sign in to this Bansify Account. Connect only an account you control.'
      }
      user={user}
      busy={busy}
      isDirty={password.length > 0}
      onClose={onClose}
    >
      {loading ? (
        <p role="status">Loading connected Google account and provider availability…</p>
      ) : loadFailed ? (
        <>
          <p role="alert">
            Could not load Google sign-in status. Existing sign-in settings are unchanged.
          </p>
          <button
            type="button"
            className="btn btn-tonal"
            id="retry-google"
            onClick={() => void loadLinks()}
          >
            Retry
          </button>
        </>
      ) : (
        <form id="google-method-form" onSubmit={handleConnectSubmit}>
          <p>
            Review connection → Verify this account → Choose a Google account → Return here to
            confirm.
          </p>
          {!available && (
            <p role="status">
              Google linking is not available on this site right now. Existing settings are
              unchanged; try again later.
            </p>
          )}
          {links.length === 0 ? (
            <p>No Google account connected.</p>
          ) : (
            links.map((link, idx) => (
              <div className="device" key={link.id || idx}>
                <div className="device-info">
                  <div>
                    <div className="device-name">{link.email}</div>
                    <div className="device-meta">
                      Connected {formatDate(link.created_at)}
                      {link.is_recovery ? ' · Also your recovery email' : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  data-google-remove={idx}
                  disabled={busy || (!passwordSet && links.length === 1)}
                  aria-disabled={!passwordSet && links.length === 1 ? 'true' : undefined}
                  onClick={() => setPendingRemove(link)}
                >
                  Remove
                </button>
              </div>
            ))
          )}
          <p>
            {links.length} of {limit} Google account connected.
          </p>
          {!passwordSet && links.length === 1 && (
            <p>Add a password before removing your Google account.</p>
          )}
          <p>
            Removing a connected Google account signs out other devices and invalidates pending
            security proofs. It does not change your recovery email. A removed Google email can
            still receive password-reset messages if it remains your recovery address.
          </p>
          <CredentialField
            user={accountForProof}
            id="google-method-password"
            value={password}
            onChange={setPassword}
            disabled={busy}
          />
          <p id="google-method-error" className="text-danger" role="alert">
            {error}
          </p>
          <button
            type="submit"
            className="btn btn-primary"
            id="google-method-add"
            disabled={busy || links.length >= limit || !available}
          >
            Connect Google account
          </button>

          {pendingRemove && (
            <div id="action-confirmation" className="discard-changes" role="alert">
              <p>
                Remove {pendingRemove.email}? Other sessions will be signed out and pending
                security proofs invalidated. Recovery email access is separate and is not removed by
                this action. Keep another usable sign-in and security-verification method.
              </p>
              <button
                type="button"
                className="btn btn-danger-text"
                id="confirm-method-removal"
                disabled={busy}
                onClick={handleConfirmRemove}
              >
                Confirm removal
              </button>
              <button
                type="button"
                className="btn btn-tonal"
                id="cancel-method-removal"
                disabled={busy}
                autoFocus
                onClick={() => setPendingRemove(null)}
              >
                Keep method
              </button>
            </div>
          )}
        </form>
      )}
    </ModalFrame>
  );
}
