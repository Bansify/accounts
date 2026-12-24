import { useState } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { api } from '../../lib/api.ts';
import { toast } from '../../lib/common.ts';
import { captureView } from '../../lib/viewContext.ts';
import { CredentialField, DialogField, securityPost } from './DialogField.tsx';
import { ModalFrame } from './ModalFrame.tsx';

export interface ProfileSubDialogProps {
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onDataChanged: () => void;
}

export function RecoveryDialog({ user, onClose, onUserUpdated, onDataChanged }: ProfileSubDialogProps) {
  const existingEmail = (user.recovery_email || '').trim();
  const verifyExisting = user.recovery_email_verified !== true && Boolean(existingEmail);
  const [recoveryEmail, setRecoveryEmail] = useState(verifyExisting ? existingEmail : '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    const clean = recoveryEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError('Enter a valid recovery email address.');
      document.getElementById('dlg-recovery')?.focus();
      return;
    }
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await securityPost<{ user?: UserProfile }>(
        '/auth/recovery-email/request',
        { recovery_email: clean, current_password: password },
        user,
      );
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      if (res.data?.user) onUserUpdated(res.data.user);
      onDataChanged();
      onClose();
      toast('Verification sent. Your current recovery address changes only after confirmation.');
    } catch {
      if (valid()) setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title={verifyExisting && recoveryEmail.trim().toLowerCase() === existingEmail.toLowerCase() ? 'Verify recovery email' : 'Change recovery email'}
      sub={verifyExisting
        ? 'We will send a one-time verification link to this address. It cannot be used for recovery until you confirm it.'
        : 'Verify your identity and the replacement address. Your current recovery email stays active until confirmation.'}
      user={user}
      busy={busy}
      isDirty={recoveryEmail.trim().toLowerCase() !== (verifyExisting ? existingEmail.toLowerCase() : '') || password.length > 0}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="dlg-save"
          disabled={busy}
          onClick={save}
        >
          {busy ? 'Sending...' : verifyExisting && recoveryEmail.trim().toLowerCase() === existingEmail.toLowerCase()
            ? 'Send verification link'
            : 'Send change verification'}
        </button>
      }
    >
      <DialogField
        id="dlg-recovery"
        label={verifyExisting ? 'Recovery email to verify or replace' : 'Replacement recovery email'}
        type="email"
        placeholder="yourname@example.com"
        value={recoveryEmail}
        onChange={setRecoveryEmail}
        disabled={busy}
      />
      <CredentialField
        user={user}
        id="dlg-recovery-password"
        value={password}
        onChange={setPassword}
        disabled={busy}
      />
    </ModalFrame>
  );
}

export function DisconnectAppDialog({
  app,
  user,
  onClose,
  onDataChanged,
}: {
  app: { id: string; name?: string };
  user: UserProfile;
  onClose: () => void;
  onDataChanged: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (busy) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/oauth/revoke', { app_id: app.id });
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      onDataChanged();
      onClose();
      toast('App grant revoked. Previously shared data must be managed with the app.');
    } catch {
      if (valid()) setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Disconnect this app?"
      sub={`Remove the selected account’s permission grant for ${app.name || app.id}.`}
      user={user}
      busy={busy}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-danger"
          id="confirm-disconnect"
          disabled={busy}
          onClick={confirm}
        >
          {busy ? 'Saving...' : 'Disconnect confirmed app'}
        </button>
      }
    >
      <p>
        This revokes its Accounts grant and refresh access. Data already copied to the app is not
        deleted, and an app’s own signed-in session may remain. Visit the app to manage that data
        or delete its separate account.
      </p>
    </ModalFrame>
  );
}
