import { useRef, useState } from 'react';
import { api } from '../../lib/api.ts';
import { toast } from '../../lib/common.ts';

interface ResetPasswordViewProps {
  resetToken: string;
}

export function ResetPasswordView({ resetToken }: ResetPasswordViewProps) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlightRef.current) return;
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    inFlightRef.current = true;
    setBusy(true);
    try {
      const res = await api.post('/auth/reset-password', { password }, { token: resetToken });
      if (!res.ok) {
        setError(res.error || 'Reset link is invalid or expired. Please request a new one.');
        return;
      }
      toast('Password updated! You can now sign in.');
      setTimeout(() => {
        location.href = '/signin';
      }, 900);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section id="mode-reset" style={{ width: '100%' }}>
      <form id="reset-form" noValidate style={{ width: '100%' }} onSubmit={handleSubmit}>
        {error && (
          <div id="alert-reset" className="alert alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="new-password">
            New password
          </label>
          <div className="btn-field-box">
            <input
              className="input"
              id="new-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="New password (min. 8 characters)"
              autoComplete="new-password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="input-eye"
              data-eye="new-password"
              aria-label="Show password"
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          </div>
        </div>

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="confirm-password">
            Confirm new password
          </label>
          <div className="btn-field-box">
            <input
              className="input"
              id="confirm-password"
              type="password"
              placeholder="Repeat new password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block btn-lg auth-btn-outside"
          id="reset-btn"
          disabled={busy}
          aria-busy={busy ? 'true' : undefined}
        >
          {busy ? (
            <>
              <span className="spinner" /> Updating...
            </>
          ) : (
            <span>Update password</span>
          )}
        </button>
      </form>
    </section>
  );
}
