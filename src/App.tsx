import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { RootSplashPage } from './pages/RootSplashPage.tsx';
import { DashboardSkeleton } from './pages/dashboard/Skeletons.tsx';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage })),
);
const SigninPage = lazy(() =>
  import('./pages/SigninPage.tsx').then((m) => ({ default: m.SigninPage })),
);
const SignupPage = lazy(() =>
  import('./pages/SignupPage.tsx').then((m) => ({ default: m.SignupPage })),
);
const GoogleAuthPage = lazy(() =>
  import('./pages/GoogleAuthPage.tsx').then((m) => ({ default: m.GoogleAuthPage })),
);
const PrivacyPage = lazy(() =>
  import('./pages/PrivacyPage.tsx').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage.tsx').then((m) => ({ default: m.TermsPage })),
);
const VerifyRecoveryPage = lazy(() =>
  import('./pages/VerifyRecoveryPage.tsx').then((m) => ({ default: m.VerifyRecoveryPage })),
);
const OAuthCallbackPage = lazy(() =>
  import('./pages/OAuthCallbackPage.tsx').then((m) => ({ default: m.OAuthCallbackPage })),
);

const dashboardElement = (
  <Suspense fallback={<DashboardSkeleton />}>
    <DashboardPage />
  </Suspense>
);

/**
 * index.html ships one static canonical pointing at the homepage, so every
 * route below (/signin, /signup, /privacy, /terms) told Google it was a
 * duplicate of https://accounts.bansify.com/. Google's URL Inspection report
 * for /signin/ shows exactly that: userCanonical = the homepage.
 *
 * Keep <link rel="canonical"> self-referencing for the indexable routes, using
 * the same trailing-slash URLs as public/sitemap.xml. App-only routes (/me,
 * /u/*, /oauth/callback, /verify-recovery) keep the homepage canonical.
 */
const INDEXABLE_PATHS = new Set(['/', '/signin', '/signup', '/privacy', '/terms']);

function CanonicalLink() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const href = INDEXABLE_PATHS.has(path)
      ? `https://accounts.bansify.com${path === '/' ? '/' : `${path}/`}`
      : 'https://accounts.bansify.com/';
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', href);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <CanonicalLink />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<RootSplashPage />} />
          <Route path="/me" element={dashboardElement} />
          <Route path="/me/*" element={dashboardElement} />
          <Route path="/u/:authuser" element={dashboardElement} />
          <Route path="/u/:authuser/*" element={dashboardElement} />
          <Route path="/signin" element={<SigninPage />} />
          <Route path="/signin/google" element={<GoogleAuthPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/verify-recovery" element={<VerifyRecoveryPage />} />
          <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
export default App;
