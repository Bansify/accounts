import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../lib/common.ts';
import { BANSIFY_CONFIG } from '../../lib/config.ts';

export function useGoogleLinkToast(search: string) {
  useEffect(() => {
    const params = new URLSearchParams(search);
    const googleParam = params.get('google');
    if (googleParam === 'linked') {
      toast(
        params.get('notification') === 'failed'
          ? 'Google account connected, but the email alert could not be delivered.'
          : 'Google account connected.',
      );
      const clean = new URL(window.location.href);
      clean.searchParams.delete('google');
      clean.searchParams.delete('notification');
      history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
    } else if (googleParam === 'limit') {
      toast(
        'This Google account is already connected to 5 Bansify Accounts (the maximum allowed).',
        'error',
      );
      const clean = new URL(window.location.href);
      clean.searchParams.delete('google');
      history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
    }
  }, [search]);
}

export function DashboardBootError({ message }: { message: string }) {
  return (
    <div id="auth-loading" className="me-loading" role="status" data-nosnippet>
      <p style={{ fontWeight: 500, color: 'var(--text)' }}>{message}</p>
      <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
        <button
          type="button"
          className="btn btn-tonal"
          id="btn-retry-load"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
        <a className="btn btn-primary" href="/signin?next=%2Fu%2F0%2Fme">
          Sign in
        </a>
      </div>
    </div>
  );
}

export function DashboardFooter() {
  return (
    <footer className="footer">
      <div className="footer-inner container">
        <div className="flex items-center gap-2">
          <img src="/icon-192.png" alt="" style={{ width: 16, height: 16, borderRadius: 4 }} />
          <span>© 2026 Bansify · Bansify Accounts</span>
        </div>
        <div className="footer-links">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <a href={`https://${BANSIFY_CONFIG.APP_DOMAIN}`} target="_blank" rel="noopener">
            About
          </a>
        </div>
      </div>
    </footer>
  );
}
