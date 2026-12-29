import { useEffect, useState } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { toast } from '../../lib/common.ts';
import {
  changeSyncPinFlow,
  formatCooldown,
  notifySyncPinStatusChanged,
  resetSyncVault,
  setupSyncPin,
  type SyncKeyStatus,
} from '../../lib/syncPinApi.ts';
import { validateSyncPin } from '../../lib/syncPinCrypto.ts';
import { captureView } from '../../lib/viewContext.ts';
import { ModalFrame } from './ModalFrame.tsx';

function sanitizePinInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

interface SyncPinDialogBaseProps {
  user: UserProfile;
  onClose: () => void;
}

export function SetSyncPinDialog({ user, onClose }: SyncPinDialogBaseProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      setPin('');
      setConfirmPin('');
    };
  }, []);

  async function handleSave() {
    if (busy) return;
    const pinError = validateSyncPin(pin);
    if (pinError) {
      setError(pinError);
      document.getElementById('dlg-sync-pin-new')?.focus();
      return;
    }
    if (pin !== confirmPin) {
      setError('The two PIN entries do not match.');
      document.getElementById('dlg-sync-pin-confirm')?.focus();
      return;
    }

    const valid = captureView();
    const enteredPin = pin;
    setBusy(true);
    setError('');
    try {
      const res = await setupSyncPin(user.id, enteredPin);
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error?.message || 'Could not save your Sync PIN. Please try again.');
        return;
      }
      setPin('');
      setConfirmPin('');
      notifySyncPinStatusChanged();
      onClose();
      toast('Encryption Sync PIN set.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Set Encryption Sync PIN"
      sub="Choose a strong 6-digit PIN to encrypt your synced Browser passwords and autofills. Your PIN is never sent or stored in plain text."
      user={user}
      busy={busy}
      isDirty={pin.length > 0 || confirmPin.length > 0}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="dlg-sync-pin-save"
          disabled={busy}
          onClick={() => void handleSave()}
        >
          {busy ? 'Encrypting...' : 'Save Sync PIN'}
        </button>
      }
    >
      <div className="field">
        <label htmlFor="dlg-sync-pin-new">6-digit Sync PIN</label>
        <input
          id="dlg-sync-pin-new"
          className="input mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="••••••"
          disabled={busy}
          value={pin}
          onChange={(e) => setPin(sanitizePinInput(e.target.value))}
        />
        <span className="hint">Avoid repeating digits, simple sequences, or common patterns.</span>
      </div>
      <div className="field">
        <label htmlFor="dlg-sync-pin-confirm">Confirm 6-digit Sync PIN</label>
        <input
          id="dlg-sync-pin-confirm"
          className="input mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="••••••"
          disabled={busy}
          value={confirmPin}
          onChange={(e) => setConfirmPin(sanitizePinInput(e.target.value))}
        />
      </div>
    </ModalFrame>
  );
}

export function ChangeSyncPinDialog({
  user,
  initialStatus,
  onClose,
}: SyncPinDialogBaseProps & { initialStatus?: SyncKeyStatus | null }) {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [permanentlyLocked, setPermanentlyLocked] = useState(initialStatus?.permanentlyLocked === true);
  const [cooldownEndMs, setCooldownEndMs] = useState<number | null>(() => {
    if (!initialStatus || initialStatus.permanentlyLocked) return null;
    if (initialStatus.lockedUntil) {
      const end = Date.parse(initialStatus.lockedUntil);
      if (Number.isFinite(end) && end > Date.now()) return end;
    }
    return initialStatus.retryAfterSec > 0 ? Date.now() + initialStatus.retryAfterSec * 1000 : null;
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    return () => {
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    };
  }, []);

  const cooldownSec = cooldownEndMs ? Math.max(0, Math.ceil((cooldownEndMs - nowMs) / 1000)) : 0;
  const blocked = permanentlyLocked || cooldownSec > 0;

  useEffect(() => {
    if (!cooldownEndMs || cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      const next = Date.now();
      setNowMs(next);
      if (next >= cooldownEndMs) setCooldownEndMs(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownEndMs, cooldownSec]);

  async function handleChange() {
    if (busy || blocked) return;
    if (!/^\d{6}$/.test(currentPin)) {
      setError('Enter your current 6-digit Sync PIN.');
      document.getElementById('dlg-sync-pin-current')?.focus();
      return;
    }
    const newPinError = validateSyncPin(newPin);
    if (newPinError) {
      setError(newPinError);
      document.getElementById('dlg-sync-pin-new')?.focus();
      return;
    }
    if (newPin === currentPin) {
      setError('Choose a new PIN that is different from your current PIN.');
      document.getElementById('dlg-sync-pin-new')?.focus();
      return;
    }
    if (newPin !== confirmPin) {
      setError('The new PIN entries do not match.');
      document.getElementById('dlg-sync-pin-confirm')?.focus();
      return;
    }

    const valid = captureView();
    const cur = currentPin;
    const next = newPin;
    setBusy(true);
    setError('');
    try {
      const res = await changeSyncPinFlow(user.id, cur, next);
      if (!valid()) return;
      if (!res.ok) {
        const apiErr = res.error;
        if (apiErr?.permanentlyLocked) {
          setPermanentlyLocked(true);
          notifySyncPinStatusChanged();
        } else if (apiErr && (apiErr.status === 429 || (apiErr.retryAfterSec ?? 0) > 0)) {
          const secs = apiErr.retryAfterSec || 0;
          if (secs > 0) {
            setCooldownEndMs(Date.now() + secs * 1000);
            setNowMs(Date.now());
          }
          notifySyncPinStatusChanged();
        } else if (apiErr?.status === 403) {
          notifySyncPinStatusChanged();
        }
        setCurrentPin('');
        setError(apiErr?.message || 'Could not change your Sync PIN. Please try again.');
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      notifySyncPinStatusChanged();
      onClose();
      toast('Encryption Sync PIN updated.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Change Encryption Sync PIN"
      sub="Your existing synced encryption key is unwrapped strictly in your browser memory and re-wrapped with your new 6-digit PIN."
      user={user}
      busy={busy}
      isDirty={currentPin.length > 0 || newPin.length > 0 || confirmPin.length > 0}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="dlg-sync-pin-change-save"
          disabled={busy || blocked}
          onClick={() => void handleChange()}
        >
          {busy ? 'Re-encrypting...' : cooldownSec > 0 ? `Wait ${formatCooldown(cooldownSec)}` : 'Change PIN'}
        </button>
      }
    >
      {permanentlyLocked && (
        <div className="alert alert-error" role="alert">
          Vault is permanently locked after 10 wrong attempts. Use Forgot / Reset Vault to start fresh.
        </div>
      )}
      {!permanentlyLocked && cooldownSec > 0 && (
        <div className="alert" role="status" style={{ background: 'var(--warning-bg)', color: 'var(--warning)' }}>
          Cooling down. You can try again in <strong>{formatCooldown(cooldownSec)}</strong>.
        </div>
      )}
      <div className="field">
        <label htmlFor="dlg-sync-pin-current">Current 6-digit Sync PIN</label>
        <input
          id="dlg-sync-pin-current"
          className="input mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="••••••"
          disabled={busy || blocked}
          value={currentPin}
          onChange={(e) => setCurrentPin(sanitizePinInput(e.target.value))}
        />
      </div>
      <div className="field">
        <label htmlFor="dlg-sync-pin-new">New 6-digit Sync PIN</label>
        <input
          id="dlg-sync-pin-new"
          className="input mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="••••••"
          disabled={busy || blocked}
          value={newPin}
          onChange={(e) => setNewPin(sanitizePinInput(e.target.value))}
        />
      </div>
      <div className="field">
        <label htmlFor="dlg-sync-pin-confirm">Confirm new 6-digit Sync PIN</label>
        <input
          id="dlg-sync-pin-confirm"
          className="input mono"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="••••••"
          disabled={busy || blocked}
          value={confirmPin}
          onChange={(e) => setConfirmPin(sanitizePinInput(e.target.value))}
        />
      </div>
    </ModalFrame>
  );
}

export function ResetSyncPinDialog({ user, onClose }: SyncPinDialogBaseProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleReset() {
    if (busy || !confirmed) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await resetSyncVault(user.id);
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error?.message || 'Could not reset your Sync vault. Please try again.');
        return;
      }
      notifySyncPinStatusChanged();
      onClose();
      if (res.data?.browserVaultWiped === false) {
        toast(
          'Your Sync PIN was reset. Browser’s old encrypted cloud passwords can be wiped next time from Browser settings (browsing history is never touched).',
        );
      } else {
        toast('Sync vault reset. You can now set a new Encryption Sync PIN.');
      }
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Forgot / Reset Sync Vault"
      sub="This wipes your cloud-synced vault key, saved passwords, and autofill entries so you can set a new Sync PIN."
      user={user}
      danger
      busy={busy}
      isDirty={confirmed}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-danger"
          id="dlg-sync-pin-reset-confirm"
          disabled={busy || !confirmed}
          onClick={() => void handleReset()}
        >
          {busy ? 'Resetting...' : 'Reset Sync Vault'}
        </button>
      }
    >
      <div className="alert alert-error" role="alert">
        <strong>Warning:</strong> Forgetting your 6-digit Sync PIN with no unlocked device{' '}
        <strong>permanently deletes</strong> your cloud-synced passwords and autofills. Browsing
        history is never synced or touched.
      </div>
      <label className="confirmation-check">
        <input
          type="checkbox"
          id="dlg-sync-pin-wipe-ack"
          checked={confirmed}
          disabled={busy}
          onChange={(e) => setConfirmed(e.target.checked)}
        />{' '}
        I understand that resetting the vault permanently erases cloud-synced passwords and
        autofills.
      </label>
    </ModalFrame>
  );
}
