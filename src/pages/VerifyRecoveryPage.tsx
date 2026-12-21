import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout.tsx';
import { api } from '../lib/api.ts';

function readFragmentToken(hashStr: string): string | null {
  const hash = new URLSearchParams(hashStr.replace(/^#/, ''));
  const token = hash.get('token') || '';
  return token.trim() || null;
}

export function VerifyRecoveryPage() {
  const location = useLocation();
  const [token, setToken] = useState<string | null>(() => readFragmentToken(location.hash));
  const [status, setStatus] = useState<string>(
    'Confirm only if you requested this recovery-email change. Your existing address stays active until confirmation.',
  );
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const found = readFragmentToken(location.hash);
    if (found) {
      setToken(found);
      history.replaceState(null, '', location.pathname);
    } else if (!token) {
      setStatus('This recovery verification link is missing its token or was already used.');
    }
  }, [location.pathname, location.hash]);

  async function handleConfirm() {
    if (!token || busy) return;
    setBusy(true);
    setStatus('Confirming your recovery email...');
    try {
      const res = await api.post('/auth/recovery-email/verify', { token });
      if (!res.ok) {
        setStatus(res.error || 'This verification link is invalid or expired.');
        return;
      }
      setVerified(true);
      setStatus('Recovery email updated and verified. Returning to your account settings.');
      setTimeout(() => {
        window.location.href = '/me#security';
      }, 1000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Verify your recovery email"
      subtitle={status}
      subtitleId="verification-status"
      showBottomBranding={false}
      mainClassName="main auth-shell"
      pageTitle="Bansify Account - Verify email"
    >
      <button
        className="btn btn-primary btn-block btn-lg auth-btn-outside"
        id="verify-recovery"
        type="button"
        disabled={!token || busy || verified}
        aria-busy={busy ? 'true' : undefined}
        onClick={handleConfirm}
      >
        {busy ? (
          <>
            <span className="spinner" /> Verifying...
          </>
        ) : verified ? (
          'Verified'
        ) : (
          'Confirm recovery email'
        )}
      </button>
      <Link className="btn-secondary-auth" to="/me">
        Open Bansify Accounts
      </Link>
    </AuthLayout>
  );
}
