import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout.tsx';
import { safeNextUrl } from '../lib/accounts.ts';
import { isInternalAccountHubPath, mePathForAuthuser } from '../lib/authuser.ts';
import { bansifyEmail } from '../lib/config.ts';
import { googleApi } from '../lib/googleAuth.ts';

interface GoogleLinkedAccount {
  id: string;
  username: string;
  first_name?: string;
  last_name?: string;
}

interface GoogleStatusResponse {
  next_url?: string;
  add_mode?: boolean;
  accounts?: GoogleLinkedAccount[];
  max_accounts?: number;
  can_create_account?: boolean;
  first_name?: string;
  last_name?: string;
  google_email?: string;
}

export function GoogleAuthPage() {
  const routerLocation = useLocation();
  const params = useMemo(() => new URLSearchParams(routerLocation.search), [routerLocation.search]);

  const [title, setTitle] = useState('Continue with Google');
  const [message, setMessage] = useState('Checking your Google verification…');
  const [error, setError] = useState('');
  const [view, setView] = useState<'loading' | 'chooser' | 'onboarding'>('loading');

  const [nextUrl, setNextUrl] = useState('');
  const [addMode, setAddMode] = useState(false);
  const [accounts, setAccounts] = useState<GoogleLinkedAccount[]>([]);
  const [maxPerGoogle, setMaxPerGoogle] = useState(5);
  const [canCreate, setCanCreate] = useState(true);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [gender, setGender] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [confirmRecovery, setConfirmRecovery] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const firstRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);

  function showError(msg: string) {
    setError(msg);
    if (msg) setMessage('Sign-in could not continue.');
  }

  function showChooser() {
    setError('');
    setView('chooser');
    setTitle('Choose a Bansify Account');
    setMessage('Continue with an existing account, or add a new account using this Google account.');
  }

  function showOnboarding() {
    setError('');
    setView('onboarding');
    setTitle('Create your Bansify Account');
    setMessage('Choose a new Bansify username and confirm your details.');
  }

  useEffect(() => {
    if (params.has('error')) {
      setMessage('Google verification was cancelled or failed. No accounts were merged.');
      return;
    }
    if (params.get('reauth') === '1') {
      setMessage('Google verification completed. You can return to your Security settings.');
      const timer = setTimeout(() => window.close(), 1200);
      return () => clearTimeout(timer);
    }

    let cancelled = false;
    googleApi<GoogleStatusResponse>('status')
      .then((result) => {
        if (cancelled) return;
        if (!result.ok || !result.data) {
          showError(result.error || 'Google verification expired. Please sign in again.');
          return;
        }
        const data = result.data;
        setNextUrl(data.next_url || '');
        setAddMode(Boolean(data.add_mode));
        if (!Array.isArray(data.accounts)) {
          showError('Accounts needs an update. Please refresh or try again later.');
          return;
        }
        setAccounts(data.accounts);
        const max = Number(data.max_accounts) || 5;
        setMaxPerGoogle(max);
        setCanCreate(data.can_create_account !== false && data.accounts.length < max);
        setFirstName(data.first_name || '');
        setLastName(data.last_name || '');
        setGoogleEmail(data.google_email || '');

        if (data.accounts.length > 0) {
          setView('chooser');
          setTitle('Choose a Bansify Account');
          setMessage(
            'Continue with an existing account, or add a new account using this Google account.',
          );
        } else {
          setView('onboarding');
          setTitle('Create your Bansify Account');
          setMessage('Choose a new Bansify username and confirm your details.');
        }
      })
      .catch(() => {
        if (!cancelled) showError('Could not finish Google sign-in. Please try again.');
      });

    return () => {
      cancelled = true;
    };
  }, [params]);

  async function finish(body: Record<string, unknown>, busyKey: string) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusyAction(busyKey);
    try {
      const result = await googleApi<{ authuser?: number }>('finish', body);
      if (!result.ok || !result.data) {
        showError(result.error || 'Could not finish signing in.');
        return;
      }
      const authuser = Number.isInteger(result.data.authuser) ? Number(result.data.authuser) : 0;
      const defaultMe = mePathForAuthuser(authuser);
      window.location.replace(
        !nextUrl || isInternalAccountHubPath(nextUrl)
          ? defaultMe
          : safeNextUrl(nextUrl, defaultMe),
      );
    } finally {
      inFlightRef.current = false;
      setBusyAction(null);
    }
  }

  const backHref = (() => {
    if (!nextUrl && !addMode) return '/signin/';
    const url = new URL('/signin/', window.location.origin);
    if (addMode) {
      url.searchParams.set('choose', '1');
      url.searchParams.set('add', '1');
    }
    if (nextUrl) url.searchParams.set('next', nextUrl);
    return url.pathname + url.search;
  })();

  return (
    <AuthLayout
      title={title}
      subtitle={message}
      subtitleId="google-message"
      mainClassName="main auth-shell"
      bodyClasses={['page-google-signin']}
      pageTitle="Bansify Account - Google sign-in"
    >
      <p id="google-error" className="text-danger google-error-banner" role="alert">
        {error}
      </p>

      <form
        id="google-chooser"
        className="google-auth-form"
        hidden={view !== 'chooser'}
        onSubmit={(e) => {
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          if (!submitter?.value) {
            showError('Choose an account to continue.');
            return;
          }
          setError('');
          finish({ action: 'select', account_id: submitter.value }, `select:${submitter.value}`);
        }}
      >
        <div className="chooser-list" id="google-account-list" aria-label="Linked Bansify accounts">
          {accounts.map((account) => {
            const name =
              `${account.first_name || ''} ${account.last_name || ''}`.trim() || account.username;
            const busyThis = busyAction === `select:${account.id}`;
            return (
              <button
                key={account.id}
                type="submit"
                name="account_id"
                value={account.id}
                className="chooser-row"
                disabled={Boolean(busyAction)}
                aria-busy={busyThis ? 'true' : undefined}
              >
                <span className="acct-plus" aria-hidden="true">
                  {name.slice(0, 1).toUpperCase()}
                </span>
                <span className="chooser-meta">
                  <span className="chooser-name">
                    {busyThis ? 'Signing in...' : name}
                  </span>
                  <span className="chooser-email">{bansifyEmail(account.username)}</span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`chooser-row chooser-add${canCreate ? '' : ' is-disabled'}`}
          id="google-add-new"
          aria-disabled={canCreate ? 'false' : 'true'}
          title={
            canCreate
              ? ''
              : `Maximum ${maxPerGoogle} Bansify Accounts per Google account reached`
          }
          onClick={() => {
            if (!canCreate) {
              showError(
                'You can create or link up to 5 Bansify Accounts per Google account. Choose an existing account above.',
              );
              return;
            }
            if (inFlightRef.current) return;
            showOnboarding();
            setTimeout(() => firstRef.current?.focus({ preventScroll: true }), 0);
          }}
        >
          <span className="acct-plus" aria-hidden="true">
            +
          </span>
          <span>Add new account</span>
        </button>
      </form>

      <form
        id="google-onboarding"
        className="google-auth-form"
        hidden={view !== 'onboarding'}
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          finish(
            {
              action: 'create',
              username,
              first_name: firstName,
              last_name: lastName,
              gender,
              confirm_recovery_email: confirmRecovery,
              accept_terms: acceptTerms,
            },
            'create',
          );
        }}
      >
        <p className="google-passwordless-note">
          No password will be created. You can add one later in Security.
        </p>
        <div className="google-name-grid">
          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="google-first">
              First name
            </label>
            <div className="btn-field-box">
              <input
                ref={firstRef}
                className="input"
                id="google-first"
                placeholder="First name"
                autoComplete="given-name"
                maxLength={100}
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
          </div>
          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="google-last">
              Last name
            </label>
            <div className="btn-field-box">
              <input
                className="input"
                id="google-last"
                placeholder="Last name"
                autoComplete="family-name"
                maxLength={100}
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="google-username">
            Bansify username
          </label>
          <div className="btn-field-box">
            <input
              className="input mono"
              id="google-username"
              placeholder="username"
              autoComplete="username"
              minLength={3}
              maxLength={24}
              pattern="[a-z0-9]{3,24}"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <p id="google-address" className="google-address-preview">
            {username.trim() ? bansifyEmail(username.trim().toLowerCase()) : ''}
          </p>
        </div>

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="google-gender">
            Gender (optional)
          </label>
          <div className="btn-field-box">
            <select
              className="input"
              id="google-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
            >
              <option value="">Not set</option>
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
              <option>Rather not say</option>
            </select>
          </div>
        </div>

        <div className="google-recovery-card">
          <p id="google-recovery-address" className="google-recovery-pill">
            {googleEmail ? `Google email: ${googleEmail}` : ''}
          </p>
          <label className="google-check-row">
            <input
              type="checkbox"
              id="google-confirm-recovery"
              required
              checked={confirmRecovery}
              onChange={(e) => setConfirmRecovery(e.target.checked)}
            />
            <span>Use this Google email as my recovery email.</span>
          </label>
          <p className="google-disclosure">
            Recovery through this address is not an independent fallback if you lose access to
            Google. Email password recovery requires an added password and a verified recovery
            address. Third-party email addresses may need separate verification.
          </p>
          <p className="google-disclosure">
            Your chosen Bansify address does not automatically create a mailbox.
          </p>
        </div>

        <label className="google-check-row google-terms-card">
          <input
            type="checkbox"
            id="google-terms"
            required
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
          />
          <span>
            I agree to the{' '}
            <a href="/terms/" target="_blank" rel="noopener" className="accent-link">
              Terms
            </a>{' '}
            and{' '}
            <a href="/privacy/" target="_blank" rel="noopener" className="accent-link">
              Privacy Policy
            </a>
            .
          </span>
        </label>

        <button
          className="btn btn-primary btn-block btn-lg auth-btn-outside"
          type="submit"
          id="google-create"
          disabled={busyAction === 'create'}
          aria-busy={busyAction === 'create' ? 'true' : undefined}
        >
          {busyAction === 'create' ? (
            <>
              <span className="spinner" /> Creating account...
            </>
          ) : (
            'Create account'
          )}
        </button>

        <button
          type="button"
          className="btn-secondary-auth"
          id="google-choose-back"
          hidden={accounts.length === 0}
          onClick={() => {
            if (!inFlightRef.current) showChooser();
          }}
        >
          Back to accounts
        </button>
      </form>

      <Link to={backHref} className="btn-secondary-auth google-back-link">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
