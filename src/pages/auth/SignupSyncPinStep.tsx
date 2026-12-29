import { useEffect, useState } from 'react';
import { toast } from '../../lib/common.ts';
import { setupSyncPin } from '../../lib/syncPinApi.ts';
import { validateSyncPin } from '../../lib/syncPinCrypto.ts';

interface SignupSyncPinStepProps {
  accountId: string;
  onComplete: () => void;
}

function sanitizePin(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function SignupSyncPinStep({ accountId, onComplete }: SignupSyncPinStepProps) {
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

  async function handleSetPin() {
    if (busy) return;
    const pinError = validateSyncPin(pin);
    if (pinError) {
      setError(pinError);
      return;
    }
    if (pin !== confirmPin) {
      setError('The two PIN entries do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await setupSyncPin(accountId, pin);
      if (!res.ok) {
        setError(res.error?.message || 'Could not save your Sync PIN. You can skip and set it later in Security.');
        return;
      }
      setPin('');
      setConfirmPin('');
      toast('Encryption Sync PIN set!');
      onComplete();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="signup-step-sync-pin" style={{ width: '100%' }}>
      {error && (
        <div id="alert-signup-sync-pin" className="alert alert-error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      <div className="auth-field-group">
        <label className="auth-field-label" htmlFor="signup_sync_pin">
          6-digit Encryption Sync PIN (optional)
        </label>
        <div className="btn-field-box">
          <input
            className="input mono"
            id="signup_sync_pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            placeholder="••••••"
            disabled={busy}
            value={pin}
            onChange={(e) => setPin(sanitizePin(e.target.value))}
          />
        </div>
        <div className="hint" style={{ marginTop: 6 }}>
          Protects cloud-synced Browser passwords and autofills. Browsing history is never synced.
        </div>
      </div>

      <div className="auth-field-group">
        <label className="auth-field-label" htmlFor="signup_sync_pin_confirm">
          Confirm 6-digit Sync PIN
        </label>
        <div className="btn-field-box">
          <input
            className="input mono"
            id="signup_sync_pin_confirm"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            placeholder="••••••"
            disabled={busy}
            value={confirmPin}
            onChange={(e) => setConfirmPin(sanitizePin(e.target.value))}
          />
        </div>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-block btn-lg auth-btn-outside"
        id="btn-signup-sync-pin-save"
        disabled={busy}
        onClick={() => void handleSetPin()}
      >
        {busy ? (
          <>
            <span className="spinner" /> Encrypting...
          </>
        ) : (
          <span>Set PIN &amp; continue</span>
        )}
      </button>

      <button
        type="button"
        className="btn-secondary-auth"
        id="btn-signup-sync-pin-skip"
        disabled={busy}
        onClick={() => {
          setPin('');
          setConfirmPin('');
          onComplete();
        }}
      >
        <span>Skip for now</span>
      </button>
    </div>
  );
}
