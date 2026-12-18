import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

const CRAWLER_RE =
  /\b(Googlebot|Google-InspectionTool|Storebot-Google|GoogleOther|bingbot|DuckDuckBot|Slurp|Baiduspider|YandexBot|facebookexternalhit|Twitterbot|LinkedInBot|WhatsApp|TelegramBot)\b/i;

export function RootSplashPage() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    document.title = 'Bansify Account';
    document.body.classList.add('auth-legacy-page');
    if (!CRAWLER_RE.test(navigator.userAgent || '')) {
      navigate(`/me${location.search}${location.hash}`, { replace: true });
    }
    return () => {
      document.body.classList.remove('auth-legacy-page');
    };
  }, [navigate, location.search, location.hash]);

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
