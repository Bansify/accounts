import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { DashboardSkeleton } from './dashboard/Skeletons.tsx';

const CRAWLER_RE =
  /\b(Googlebot|Google-InspectionTool|Storebot-Google|GoogleOther|bingbot|DuckDuckBot|Slurp|Baiduspider|YandexBot|facebookexternalhit|Twitterbot|LinkedInBot|WhatsApp|TelegramBot)\b/i;

export function RootSplashPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const isCrawler = typeof navigator !== 'undefined' && CRAWLER_RE.test(navigator.userAgent || '');

  useEffect(() => {
    document.title = 'Bansify Account';
    if (!isCrawler) {
      const params = new URLSearchParams(location.search);
      const isAuthIntent =
        params.get('add') === '1' ||
        params.get('choose') === '1' ||
        params.get('form') === '1' ||
        params.get('forgot') === '1';
      if (isAuthIntent) {
        navigate(`/signin${location.search}${location.hash}`, { replace: true });
        return undefined;
      }
      navigate(`/me${location.search}${location.hash}`, { replace: true });
      return undefined;
    }
    document.body.classList.add('auth-legacy-page');
    return () => {
      document.body.classList.remove('auth-legacy-page');
    };
  }, [isCrawler, navigate, location.search, location.hash]);

  if (!isCrawler) {
    return <DashboardSkeleton />;
  }

  return (
    <main className="root-splash" aria-live="polite">
      <Link className="root-splash-brand" to="/me" aria-label="Open Bansify Accounts">
        <img className="root-splash-logo" src="/icon-192.png" alt="Bansify Accounts" />
        <span className="sr-only">
          Bansify Account | India&apos;s Account - unified digital identity for Bansify Mail, Drive,
          Meet, Pay, AI, and Notes.
        </span>
      </Link>
    </main>
  );
}
