import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { api } from '../../lib/api.ts';
import { BANSIFY_CONFIG } from '../../lib/config.ts';

interface ForgotPasswordViewProps {
  open: boolean;
  initialIdentifier?: string;
  submitRef: MutableRefObject<(() => Promise<void>) | null>;
  onBusyChange: (busy: boolean) => void;
}

export function ForgotPasswordView({
  open,
  initialIdentifier = '',
  submitRef,
  onBusyChange,
}: ForgotPasswordViewProps) {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [error, setError] = useState('');
  const [doneUser, setDoneUser] = useState('');
  const [devResetLink, setDevResetLink] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setIdentifier((prev) => (prev.trim() ? prev : initialIdentifier));
    const timer = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [open, initialIdentifier]);

  useEffect(() => {
    submitRef.current = async () => {
      if (inFlightRef.current) return;
      setError('');
      setDoneUser('');
      setDevResetLink('');

      const clean = identifier.trim().toLowerCase();
      if (!clean) {
        setError('Please enter your email or username.');
        inputRef.current?.focus();
        return;
      }

      inFlightRef.current = true;
      onBusyChange(true);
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
        onBusyChange(false);
      }
    };
    return () => {
      submitRef.current = null;
    };
  }, [identifier, submitRef, onBusyChange]);

  if (!open) return null;

  return (
    <div id="signin-forgot-details">
      {error && (
        <div id="alert-forgot" className="alert alert-error" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div className="auth-field-group">
        <label className="auth-field-label" htmlFor="forgot-username">
          Email or Username
        </label>
        <div className="btn-field-box">
          <input
            ref={inputRef}
            className="input"
            id="forgot-username"
            type="text"
            placeholder={`username@${BANSIFY_CONFIG.APP_DOMAIN}`}
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitRef.current?.();
              }
            }}
          />
        </div>
        <div className="hint" style={{ marginTop: 6 }}>
          Reset link will be sent to your recovery email.
        </div>
      </div>

      {doneUser && (
        <div id="done-forgot" className="alert alert-success" style={{ marginTop: 0, marginBottom: 14 }}>
          If an account exists for <b>{doneUser}</b>, a reset link has been sent to its
          recovery email. Please check your inbox and spam folder.
          {devResetLink && (
            <div className="mt-2 text-xs">
              <b>DEV_MODE:</b> <a href={devResetLink}>Click here for the reset link</a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
