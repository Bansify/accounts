import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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

export function App() {
  return (
    <BrowserRouter>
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
