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

export type SigninMode = 'signin' | 'forgot' | 'reset' | 'chooser';

export function validateIdentifier(raw: string): {
  ok: boolean;
  error?: string;
  isThirdParty?: boolean;
  type?: 'phone' | 'email' | 'username';
  identifier?: string;
  display?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Please enter your username, email or phone number.',
      isThirdParty: false,
    };
  }

  const appDomain = (BANSIFY_CONFIG.APP_DOMAIN || 'bansify.com').toLowerCase();
  const digitsOnly = trimmed.replace(/[\s\-()]/g, '');
  if (/^(\+)?[0-9]{7,15}$/.test(digitsOnly)) {
    return { ok: true, type: 'phone', identifier: trimmed, display: trimmed };
  }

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
  const [chooserState, setChooserState] = useState<AccountsState | null>(null);

  const [step, setStep] = useState<'identifier' | 'password'>('identifier');
  const [identifier, setIdentifier] = useState('');
  const [verifiedIdentifier, setVerifiedIdentifier] = useState('');
  const [chipDisplay, setChipDisplay] = useState('user');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldError, setFieldError] = useState('');
  const [alertError, setAlertError] = useState('');
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const latestIdentifierRef = useRef(identifier);
  latestIdentifierRef.current = identifier;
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
    if (mode === 'forgot') return 'Reset your password to regain access to your account.';
    if (mode === 'reset') return 'Your reset link is verified. Choose a new password below.';
    if (mode === 'chooser') {
      return nextParam ? 'Choose a Bansify Account to continue' : 'Choose an account';
    }
    if (addMode) return 'Add another Bansify Account on this device.';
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

  function goToIdentifierStep() {
    generationRef.current += 1;
    setStep('identifier');
    setPassword('');
    setAlertError('');
    setFieldError('');
    setTimeout(() => identifierRef.current?.focus(), 0);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlightRef.current) return;
    setAlertError('');

    if (step === 'identifier') {
      const val = validateIdentifier(identifier);
      if (!val.ok || !val.identifier) {
        if (val.isThirdParty) {
          setFieldError(val.error || '');
          setAlertError('');
        } else {
          setFieldError('');
          setAlertError(val.error || 'Please enter your username, email or phone number.');
        }
        identifierRef.current?.focus();
        return;
      }

      const gen = ++generationRef.current;
      inFlightRef.current = true;
      setBusyLabel('Checking...');
      try {
        const lookup = await api.post<{ exists?: boolean; error?: string }>(
          '/auth/check-identifier',
          { identifier: val.identifier },
        );
        if (
          gen !== generationRef.current ||
          validateIdentifier(latestIdentifierRef.current).identifier !== val.identifier
        ) {
          return;
        }
        if (!lookup.ok || (lookup.data && lookup.data.exists === false)) {
          const msg =
            lookup.data?.error ||
            lookup.error ||
            "This username doesn't exist. Check the spelling, or create a new account.";
          setFieldError(msg);
          setAlertError('');
          identifierRef.current?.focus();
          return;
        }

        setFieldError('');
        setAlertError('');
        setStep('password');
        setVerifiedIdentifier(val.identifier);
        setChipDisplay(val.display || val.identifier);
        setTimeout(() => passwordRef.current?.focus(), 0);
      } finally {
        inFlightRef.current = false;
        setBusyLabel(null);
      }
      return;
    }

    const activeIdentifier = verifiedIdentifier || identifier.trim();
    if (!activeIdentifier) {
      goToIdentifierStep();
      setAlertError('Please enter your username or email.');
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
        identifier: activeIdentifier,
        password,
        remember: true,
        add: addMode,
      });

      if (gen !== generationRef.current) return;
      if (!res.ok || !res.data) {
        const msg = res.error || 'Incorrect password. Try again or use Forgot password.';
        if (/username doesn't exist|isn't registered|doesn't exist/i.test(msg)) {
          goToIdentifierStep();
          setFieldError(msg);
          return;
        }
        setAlertError(msg);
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
      activeTab="signin"
      hideTabs={mode !== 'signin'}
      subtitle={subtitle}
      bodyClasses={['page-signin']}
      pageTitle="Bansify Account"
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

            <div id="step-identifier" className={step === 'identifier' ? undefined : 'hidden'}>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="identifier">
                  Email, Phone or Username
                </label>
                <div
                  className={`btn-field-box${fieldError ? ' box-error' : ''}`}
                  id="identifier-box"
                >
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
                    onChange={(e) => handleIdentifierChange(e.target.value)}
                  />
                </div>
                {fieldError && (
                  <div id="identifier-error-note" className="auth-field-error-note">
                    {fieldError}
                  </div>
                )}
              </div>
              <div className="auth-recovery-action">
                <button
                  type="button"
                  className="auth-inline-text-btn btn-forgot-action"
                  data-goto="forgot"
                  onClick={() => setMode('forgot')}
                >
                  <span>Forgot password?</span>
                </button>
              </div>
            </div>

            <div id="step-password" className={step === 'password' ? undefined : 'hidden'}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                <button
                  type="button"
                  id="btn-back-to-identifier"
                  className="auth-user-chip"
                  title="Change identifier"
                  onClick={goToIdentifierStep}
                >
                  <span className="auth-user-chip-text" id="chip-user-text">
                    {chipDisplay}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: 'var(--accent)',
                      marginLeft: 6,
                      fontWeight: 700,
                    }}
                  >
                    Edit
                  </span>
                </button>
              </div>
              <div className="auth-field-group">
                <label className="auth-field-label" htmlFor="password">
                  Password
                </label>
                <div className="btn-field-box">
                  <input
                    ref={passwordRef}
                    className="input"
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="input-eye"
                    data-eye="password"
                    aria-label="Show password"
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
                  data-goto="forgot"
                  onClick={() => setMode('forgot')}
                >
                  <span>Forgot password?</span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg auth-btn-outside"
              id="signin-btn"
              disabled={Boolean(busyLabel)}
              aria-busy={busyLabel ? 'true' : undefined}
            >
              {busyLabel ? (
                <>
                  <span className="spinner" /> {busyLabel}
                </>
              ) : (
                <span>{step === 'identifier' ? 'Next' : 'Sign In'}</span>
              )}
            </button>

            <GoogleButton
              visible={step === 'identifier'}
              buttonStyle={{ marginTop: 0 }}
              errorStyle={{ margin: '4px 0 0', textAlign: 'left' }}
            />
          </form>
        </section>
      )}

      {mode === 'forgot' && (
        <ForgotPasswordView onBackToSignin={() => setMode('signin')} />
      )}

      {mode === 'reset' && resetToken && <ResetPasswordView resetToken={resetToken} />}
    </AuthLayout>
  );
}
