import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout.tsx';
import { GoogleButton } from '../components/GoogleButton.tsx';
import { api, clearTokens } from '../lib/api.ts';
import { safeNextUrl } from '../lib/accounts.ts';
import type { AccountsState } from '../lib/accounts.ts';
import { isInternalAccountHubPath, mePathForAuthuser } from '../lib/authuser.ts';
import { redirectIfAuthed, toast } from '../lib/common.ts';
import { BANSIFY_CONFIG } from '../lib/config.ts';
import { AccountChooser } from './auth/AccountChooser.tsx';
import { ForgotPasswordView } from './auth/ForgotPasswordView.tsx';
import { ResetPasswordView } from './auth/ResetPasswordView.tsx';

export type SigninMode = 'signin' | 'reset' | 'chooser';

export function validateIdentifier(raw: string): {
  ok: boolean;
  error?: string;
  isThirdParty?: boolean;
  type?: 'email' | 'username';
  identifier?: string;
  display?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Please enter your email or username.',
      isThirdParty: false,
    };
  }

  const appDomain = (BANSIFY_CONFIG.APP_DOMAIN || 'bansify.com').toLowerCase();

  if (trimmed.includes('@')) {
    const lower = trimmed.toLowerCase();
    const parts = lower.split('@');
    const domainPart = parts[1] || '';
    if (domainPart !== appDomain) {
      return {
        ok: false,
        error: `Only @${appDomain} suffix is allowed.`,
        isThirdParty: true,
      };
    }
    return { ok: true, type: 'email', identifier: lower, display: lower };
  }

  const fullEmail = `${trimmed.toLowerCase()}@${appDomain}`;
  return {
    ok: true,
    type: 'username',
    identifier: fullEmail,
    display: fullEmail,
  };
}

export function extractResetToken(search = location.search, hashStr = location.hash): string | null {
  const hash = new URLSearchParams(hashStr.replace(/^#/, ''));
  const query = new URLSearchParams(search);
  return hash.get('access_token') || query.get('code') || query.get('token') || null;
}

export function SigninPage() {
  const routerLocation = useLocation();
  const params = useMemo(() => new URLSearchParams(routerLocation.search), [routerLocation.search]);
  const addMode = params.get('add') === '1';
  const nextParam = params.get('next') || '';

  const [resetToken, setResetToken] = useState<string | null>(() =>
    extractResetToken(routerLocation.search, routerLocation.hash),
  );
  const [mode, setMode] = useState<SigninMode>(() =>
    extractResetToken(routerLocation.search, routerLocation.hash) ? 'reset' : 'signin',
  );
  const [forgotOpen, setForgotOpen] = useState(
    () => new URLSearchParams(routerLocation.search).get('forgot') === '1',
  );
  const [chooserState, setChooserState] = useState<AccountsState | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldError, setFieldError] = useState('');
  const [alertError, setAlertError] = useState('');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [forgotBusy, setForgotBusy] = useState(false);

  const identifierRef = useRef<HTMLInputElement>(null);
  const forgotSubmitRef = useRef<(() => Promise<void>) | null>(null);
  const inFlightRef = useRef(false);
  const generationRef = useRef(0);

  useEffect(() => {
    const token = extractResetToken(routerLocation.search, routerLocation.hash);
    if (token) {
      setResetToken(token);
      setMode('reset');
      history.replaceState(null, '', routerLocation.pathname);
      return;
    }

    if (new URLSearchParams(routerLocation.search).get('forgot') === '1') return;

    let cancelled = false;
    redirectIfAuthed().then((state) => {
      if (cancelled) return;
      if (state.showChooser && state.accountsState) {
        setChooserState(state.accountsState);
        setMode('chooser');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [routerLocation.pathname, routerLocation.search, routerLocation.hash]);

  const subtitle = (() => {
    if (mode === 'reset') return 'Your reset link is verified. Choose a new password below.';
    if (mode === 'signin') return addMode ? 'Add another Bansify Account on this device.' : "India's Account - one identity for all Bansify apps.";
    if (mode === 'chooser') {
      return nextParam ? 'Choose a Bansify Account to continue' : 'Choose an account';
    }
    return "India's Account - one identity for all Bansify apps.";
  })();

  function handleIdentifierChange(val: string) {
    setIdentifier(val);
    const trimmed = val.trim().toLowerCase();
    const appDomain = (BANSIFY_CONFIG.APP_DOMAIN || 'bansify.com').toLowerCase();
    if (trimmed.includes('@')) {
      const domain = trimmed.split('@')[1] || '';
      if (domain && domain.includes('.') && domain !== appDomain) {
        setFieldError(`Only @${appDomain} suffix is allowed.`);
        return;
      }
      if (domain && !appDomain.startsWith(domain)) {
        setFieldError(`Only @${appDomain} suffix is allowed.`);
        return;
      }
    }
    setFieldError('');
    setAlertError('');
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (forgotOpen) {
      await forgotSubmitRef.current?.();
      return;
    }
    if (inFlightRef.current) return;
    setAlertError('');
    setFieldError('');

    const parsed = validateIdentifier(identifier);
    if (!parsed.ok || !parsed.identifier) {
      setFieldError(parsed.isThirdParty ? parsed.error || '' : '');
      setAlertError(parsed.isThirdParty ? '' : parsed.error || 'Enter your email or username.');
      identifierRef.current?.focus();
      return;
    }
    if (!password) {
      setAlertError('Please enter your password.');
      return;
    }

    const path = addMode ? '/auth/signin?add=1' : '/auth/signin';
    const gen = ++generationRef.current;
    inFlightRef.current = true;
    setBusyLabel('Signing in...');
    clearTokens();
    try {
      const res = await api.post<{
        authuser?: number;
        user: { first_name?: string; username: string };
      }>(path, {
        identifier: parsed.identifier,
        password,
        remember: true,
        add: addMode,
      });

      if (gen !== generationRef.current) return;
      if (!res.ok || !res.data) {
        setAlertError(res.error || 'Could not sign in. Check your details and try again.');
        return;
      }

      toast(`Welcome back, ${res.data.user.first_name || res.data.user.username}!`);
      const authuser = Number.isInteger(res.data.authuser) ? Number(res.data.authuser) : 0;
      const defaultMe = mePathForAuthuser(authuser);
      window.location.href =
        !nextParam || isInternalAccountHubPath(nextParam)
          ? defaultMe
          : safeNextUrl(nextParam, defaultMe);
    } finally {
      inFlightRef.current = false;
      setBusyLabel(null);
    }
  }

  return (
    <AuthLayout
      title={addMode && mode === 'signin' ? 'Add another account' : mode === 'reset' ? 'Password recovery' : 'Bansify Accounts'}
      activeTab="signin"
      hideTabs={mode !== 'signin'}
      subtitle={subtitle}
      bodyClasses={['page-signin']}
      pageTitle="Bansify Account"
      headerBack={
        addMode && mode === 'signin'
          ? {
              label: 'Back to account',
              onClick: () => {
                const ref = document.referrer;
                if (ref && ref.startsWith(window.location.origin) && window.history.length > 1) {
                  window.history.back();
                } else {
                  window.location.href = '/me';
                }
              },
            }
          : undefined
      }
    >
      {mode === 'chooser' && chooserState && (
        <AccountChooser
          initialState={chooserState}
          nextParam={nextParam}
          onEmpty={() => setMode('signin')}
        />
      )}

      {mode === 'signin' && (
        <section id="mode-signin" style={{ width: '100%' }} data-nosnippet>
          <form
            id="signin-form"
            noValidate
            style={{ width: '100%' }}
            onSubmit={handleFormSubmit}
          >
            {alertError && (
              <div
                id="alert-signin"
                className="alert alert-error"
                style={{ marginBottom: 14 }}
              >
                {alertError}
              </div>
            )}

            {addMode && (
              <div className="add-account-context" role="status">
                <strong>Your current account stays signed in</strong>
                <span>Enter another account below. You can switch accounts from the account menu after adding it.</span>
              </div>
            )}

            <div className="auth-field-group">
              <label className="auth-field-label" htmlFor="identifier">
                Email or Username
              </label>
              <div className={`btn-field-box${fieldError ? ' box-error' : ''}`} id="identifier-box">
                <input
                  ref={identifierRef}
                  className="input mono"
                  id="identifier"
                  type="text"
                  placeholder={`username@${BANSIFY_CONFIG.APP_DOMAIN}`}
                  autoComplete="username"
                  required
                  autoFocus
                  value={identifier}
                  onFocus={() => { if (forgotOpen) setForgotOpen(false); }}
                  onClick={() => { if (forgotOpen) setForgotOpen(false); }}
                  onChange={(e) => handleIdentifierChange(e.target.value)}
                />
              </div>
              {fieldError && <div id="identifier-error-note" className="auth-field-error-note">{fieldError}</div>}
            </div>

            <div className="auth-field-group">
              <label className="auth-field-label" htmlFor="password">Password</label>
              <div className="btn-field-box">
                <input
                  className="input"
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onFocus={() => { if (forgotOpen) setForgotOpen(false); }}
                  onClick={() => { if (forgotOpen) setForgotOpen(false); }}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="input-eye"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <div className="auth-recovery-action">
              <button
                type="button"
                className="auth-inline-text-btn btn-forgot-action"
                id="signin-forgot-toggle"
                aria-expanded={forgotOpen ? 'true' : 'false'}
                aria-controls="signin-forgot-details"
                onClick={() => setForgotOpen((prev) => !prev)}
              >
                <span>Forgot password?</span>
                <svg
                  className="forgot-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>

            <ForgotPasswordView
              open={forgotOpen}
              initialIdentifier={identifier}
              submitRef={forgotSubmitRef}
              onBusyChange={setForgotBusy}
            />

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg auth-btn-outside"
              id="signin-btn"
              disabled={Boolean(busyLabel) || forgotBusy}
              aria-busy={busyLabel || forgotBusy ? 'true' : undefined}
            >
              {forgotOpen ? (
                forgotBusy ? (
                  <>
                    <span className="spinner" /> Sending...
                  </>
                ) : (
                  <span>Send reset link</span>
                )
              ) : busyLabel ? (
                <>
                  <span className="spinner" /> {busyLabel}
                </>
              ) : (
                <span>{addMode ? 'Add account' : 'Sign In'}</span>
              )}
            </button>

            <GoogleButton
              buttonStyle={{ marginTop: 0 }}
              errorStyle={{ margin: '4px 0 0', textAlign: 'left' }}
            />
          </form>
        </section>
      )}

      {mode === 'reset' && resetToken && <ResetPasswordView resetToken={resetToken} />}
    </AuthLayout>
  );
}
