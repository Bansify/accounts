import { useState } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { api, clearTokens } from '../../lib/api.ts';
import { toast } from '../../lib/common.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { captureView } from '../../lib/viewContext.ts';
import { CredentialField, DialogField, securityPost } from './DialogField.tsx';
import { GoogleSettingsDialog } from './GoogleSettingsDialog.tsx';
import { ModalFrame } from './ModalFrame.tsx';
import { ChangeSyncPinDialog, ResetSyncPinDialog, SetSyncPinDialog } from './SyncPinDialogs.tsx';
import type { DialogKind } from './shellConfig.ts';

interface SecurityDialogsProps {
  dialog: DialogKind;
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onDataChanged: () => void;
}

export function SecurityDialogs({
  dialog,
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: SecurityDialogsProps) {
  switch (dialog.type) {
    case 'password':
      return (
        <PasswordDialog
          user={user}
          onClose={onClose}
          onUserUpdated={onUserUpdated}
          onDataChanged={onDataChanged}
        />
      );
    case 'delete':
      return <DeleteDialog user={user} onClose={onClose} />;
    case 'session-signout':
      return (
        <SessionSignoutDialog
          session={dialog.session || null}
          user={user}
          onClose={onClose}
          onDataChanged={onDataChanged}
        />
      );
    case 'google-settings':
      return (
        <GoogleSettingsDialog
          user={user}
          onClose={onClose}
          onUserUpdated={onUserUpdated}
          onDataChanged={onDataChanged}
        />
      );
    case 'sync-pin-set':
      return <SetSyncPinDialog user={user} onClose={onClose} />;
    case 'sync-pin-change':
      return <ChangeSyncPinDialog user={user} initialStatus={dialog.status} onClose={onClose} />;
    case 'sync-pin-reset':
      return <ResetSyncPinDialog user={user} onClose={onClose} />;
    default:
      return null;
  }
}

function PasswordDialog({
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: Omit<SecurityDialogsProps, 'dialog'>) {
  const adding = user.has_password === false;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    if (busy) return;
    if (newPassword.length < 8 || newPassword.length > 128) {
      setError('Use a password between 8 and 128 characters.');
      document.getElementById('dlg-new-pw')?.focus();
      return;
    }
    if (newPassword !== confirm) {
      setError('The new passwords do not match.');
      document.getElementById('dlg-confirm-pw')?.focus();
      return;
    }
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await securityPost<{ user?: UserProfile }>(
        adding ? '/auth/add-password' : '/auth/change-password',
        { current_password: currentPassword, new_password: newPassword },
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
      toast(
        adding
          ? 'Password added. Other sessions were signed out.'
          : 'Password changed. Other sessions were signed out.',
      );
    } catch {
      if (valid()) {
        setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
      }
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title={adding ? 'Add password' : 'Change password'}
      sub="Use 8-128 characters of your choice. Other sessions will be signed out. Keep a recovery method available."
      user={user}
      busy={busy}
      isDirty={currentPassword.length > 0 || newPassword.length > 0 || confirm.length > 0}
      error={error}
      onClose={onClose}
      actions={
        <button type="button" className="btn btn-primary" id="dlg-save" disabled={busy} onClick={save}>
          {busy ? 'Saving...' : 'Update password'}
        </button>
      }
    >
      <CredentialField
        user={user}
        id="dlg-current-pw"
        value={currentPassword}
        onChange={setCurrentPassword}
        disabled={busy}
      />
      <DialogField
        id="dlg-new-pw"
        label="New password"
        type="password"
        autoComplete="new-password"
        eye
        maxLength={128}
        hint="8-128 characters. No required character combinations."
        value={newPassword}
        onChange={setNewPassword}
        disabled={busy}
      />
      <DialogField
        id="dlg-confirm-pw"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        eye
        maxLength={128}
        value={confirm}
        onChange={setConfirm}
        disabled={busy}
      />
    </ModalFrame>
  );
}

function DeleteDialog({ user, onClose }: { user: UserProfile; onClose: () => void }) {
  const [confirmUsername, setConfirmUsername] = useState('');
  const [ack, setAck] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitDelete() {
    if (busy) return;
    if (confirmUsername !== user.username) {
      setError('Enter the selected account’s exact username.');
      document.getElementById('dlg-delete-username')?.focus();
      return;
    }
    if (!ack) {
      setError('Confirm that you understand the deletion scope.');
      document.getElementById('dlg-delete-ack')?.focus();
      return;
    }
    if (!password && user.has_password !== false) {
      setError('Enter your current password.');
      document.getElementById('dlg-delete-pw')?.focus();
      return;
    }
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await securityPost('/auth/delete-account', { password }, user);
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      clearTokens();
      onClose();
      toast('The selected Accounts identity was deleted.');
      location.assign('/me');
    } catch {
      if (valid()) {
        setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
      }
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Delete your Bansify Account"
      sub="Permanent deletion of this Accounts identity cannot be undone. Export your Accounts data first."
      user={user}
      danger
      busy={busy}
      isDirty={confirmUsername.length > 0 || ack || password.length > 0}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-danger"
          id="dlg-confirm-delete"
          disabled={busy}
          onClick={submitDelete}
        >
          {busy ? 'Saving...' : 'Delete this account permanently'}
        </button>
      }
    >
      <div className="alert alert-error">
        <strong>{bansifyEmail(user.username)}</strong> is the account being deleted.
      </div>
      <p>
        This removes the Accounts profile, sign-in methods, sessions, app grants and retained
        Accounts activity. It does not guarantee deletion of Mail, Drive or other services’
        separate databases, backups or legal records. Manage those with each service first. Other
        signed-in accounts are not deleted.
      </p>
      <DialogField
        id="dlg-delete-username"
        label="Type your username to confirm"
        autoComplete="off"
        value={confirmUsername}
        onChange={setConfirmUsername}
        disabled={busy}
      />
      <label className="confirmation-check">
        <input
          type="checkbox"
          id="dlg-delete-ack"
          checked={ack}
          disabled={busy}
          onChange={(e) => setAck(e.target.checked)}
        />{' '}
        I understand this is permanent and service data is separate.
      </label>
      <CredentialField
        user={user}
        id="dlg-delete-pw"
        value={password}
        onChange={setPassword}
        disabled={busy}
      />
    </ModalFrame>
  );
}

function SessionSignoutDialog({
  session,
  user,
  onClose,
  onDataChanged,
}: {
  session: { id?: string; device_name?: string | null; browser?: string | null } | null;
  user: UserProfile;
  onClose: () => void;
  onDataChanged: () => void;
}) {
  const bulk = !session;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirmSignout() {
    if (busy) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await api.post(
        bulk ? '/auth/sessions/revoke-others' : '/auth/sessions/revoke',
        bulk ? {} : { session_id: session?.id },
      );
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      onDataChanged();
      onClose();
      toast(
        bulk
          ? 'Other sessions were signed out. This session remains active.'
          : 'The selected session was signed out.',
      );
    } catch {
      if (valid()) {
        setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
      }
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title={bulk ? 'Sign out other sessions?' : 'Sign out this session?'}
      sub={
        bulk
          ? 'Only other sessions of the selected account are affected. This session and other accounts stay signed in.'
          : 'The selected browser/app session will lose account access. Another session on the same physical device may remain signed in.'
      }
      user={user}
      busy={busy}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-danger"
          id="confirm-session-signout"
          disabled={busy}
          onClick={confirmSignout}
        >
          {busy ? 'Saving...' : 'Sign out confirmed sessions'}
        </button>
      }
    >
      <p>
        {bulk
          ? 'Save unfinished work in other sessions before continuing.'
          : `${session?.device_name || 'Unnamed session'} · ${session?.browser || 'Browser unavailable'}`}
      </p>
      <p>This does not delete device data or separately revoke connected app grants.</p>
    </ModalFrame>
  );
}
