import { useRef, useState } from 'react';
import { api } from '../../lib/api.ts';
import { BANSIFY_CONFIG } from '../../lib/config.ts';

interface ForgotPasswordViewProps {
  onBackToSignin: () => void;
  initialIdentifier?: string;
}

export function ForgotPasswordView({ onBackToSignin, initialIdentifier = '' }: ForgotPasswordViewProps) {
  const [username, setUsername] = useState(initialIdentifier);
  const [error, setError] = useState('');
  const [doneUser, setDoneUser] = useState('');
  const [devResetLink, setDevResetLink] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlightRef.current) return;
    setError('');
    setDoneUser('');
    setDevResetLink('');

    const clean = username.trim().toLowerCase();
    if (!clean) {
      setError('Please enter your username.');
      return;
    }

    inFlightRef.current = true;
    setBusy(true);
    try {
      const res = await api.post<{ dev_reset_link?: string }>('/auth/forgot-password', {
        identifier: clean,
      });
      if (!res.ok) {
        setError(res.error || 'Something went wrong. Please try again.');
        return;
      }
      setDoneUser(clean);
      if (res.data?.dev_reset_link) {
        setDevResetLink(res.data.dev_reset_link);
      }
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section id="mode-forgot" style={{ width: '100%' }}>
      <form id="forgot-form" noValidate style={{ width: '100%' }} onSubmit={handleSubmit}>
        {error && (
          <div id="alert-forgot" className="alert alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}
        {doneUser && (
          <div id="done-forgot" className="alert alert-success" style={{ marginBottom: 14 }}>
            ✅ If an account exists for <b>{doneUser}</b>, a reset link has been sent to its
            recovery email. Please check your inbox and spam folder.
            {devResetLink && (
              <div className="mt-2 text-xs">
                <b>DEV_MODE:</b> <a href={devResetLink}>Click here for the reset link</a>
              </div>
            )}
          </div>
        )}

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="forgot-username">
            Email, Phone or Username
          </label>
          <div className="btn-field-box">
            <input
              className="input mono"
              id="forgot-username"
              type="text"
              placeholder={`username@${BANSIFY_CONFIG.APP_DOMAIN}`}
              autoComplete="username"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="hint" style={{ marginTop: 6 }}>
            Reset link will be sent to your recovery email.
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-block btn-lg auth-btn-outside"
          id="forgot-btn"
          disabled={busy}
          aria-busy={busy ? 'true' : undefined}
        >
          {busy ? (
            <>
              <span className="spinner" /> Sending...
            </>
          ) : (
            <span>Send reset link</span>
          )}
        </button>

        <button
          type="button"
          className="btn-secondary-auth"
          data-goto="signin"
          onClick={onBackToSignin}
        >
          <span>Back to sign in</span>
        </button>
      </form>
    </section>
  );
}
