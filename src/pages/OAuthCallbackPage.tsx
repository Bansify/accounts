import { useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout.tsx';
import { buildAndroidCallbackIntentUrl } from '../lib/androidCallback.ts';

export function OAuthCallbackPage() {
  const routerLocation = useLocation();
  const params = useMemo(() => new URLSearchParams(routerLocation.search || ''), [routerLocation.search]);
  const hasOAuthParams = params.has('code') || params.has('error');
  const host = typeof window !== 'undefined' ? window.location.host : '';
  const intentUrl = useMemo(
    () => (hasOAuthParams && host ? buildAndroidCallbackIntentUrl(host, routerLocation.search || '') : '#'),
    [hasOAuthParams, host, routerLocation.search],
  );
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');

  const message = !hasOAuthParams
    ? 'No active authorization callback parameters were found.'
    : isAndroid
      ? 'Completing sign-in in your Android app…'
      : 'Tap the button below to return to the Bansify Accounts app.';

  useEffect(() => {
    if (!hasOAuthParams || !host || !isAndroid) return;
    const timer = window.setTimeout(() => {
      window.location.replace(intentUrl);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [hasOAuthParams, host, isAndroid, intentUrl]);

  return (
    <AuthLayout
      title="Returning to Bansify Accounts"
      subtitle={message}
      subtitleId="oauth-callback-message"
      showBottomBranding={false}
      mainClassName="main auth-shell"
      pageTitle="Bansify Account"
    >
      <a
        className="btn btn-primary btn-block btn-lg auth-btn-outside"
        id="oauth-open-app"
        href={intentUrl}
        style={{ textDecoration: 'none' }}
      >
        Open Bansify Accounts App
      </a>
      <Link className="btn-secondary-auth" to="/me">
        Continue on the web instead
      </Link>
    </AuthLayout>
  );
}
