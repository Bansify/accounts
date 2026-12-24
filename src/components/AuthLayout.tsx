import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { carryQueryToAuthHref } from '../lib/common.ts';
import { BANSIFY_CONFIG } from '../lib/config.ts';

interface AuthLayoutProps {
  title?: string;
  subtitle?: ReactNode;
  subtitleId?: string;
  subtitleNoSnippet?: boolean;
  activeTab?: 'signin' | 'signup' | null;
  hideTabs?: boolean;
  showBottomBranding?: boolean;
  containerStyle?: React.CSSProperties;
  mainClassName?: string;
  bodyClasses?: string[];
  htmlClasses?: string[];
  pageTitle?: string;
  headerBack?: { label?: string; onClick: () => void };
  children: ReactNode;
}

export function AuthLayout({
  title = 'Bansify Accounts',
  subtitle = "India's Account - one identity for all Bansify apps.",
  subtitleId = 'auth-header-sub',
  subtitleNoSnippet = false,
  activeTab = null,
  hideTabs = false,
  showBottomBranding = true,
  containerStyle,
  mainClassName = 'main',
  bodyClasses = [],
  htmlClasses = [],
  pageTitle = 'Bansify Account',
  headerBack,
  children,
}: AuthLayoutProps) {
  const location = useLocation();
  const bodyClassKey = bodyClasses.join(' ');
  const htmlClassKey = htmlClasses.join(' ');

  useEffect(() => {
    document.title = pageTitle;
    const classes = ['auth-legacy-page', ...bodyClasses].filter(Boolean);
    document.body.classList.add(...classes);
    if (htmlClasses.length > 0) {
      document.documentElement.classList.add(...htmlClasses);
    }
    return () => {
      document.body.classList.remove(...classes);
      if (htmlClasses.length > 0) {
        document.documentElement.classList.remove(...htmlClasses);
      }
    };
  }, [pageTitle, bodyClassKey, htmlClassKey]);

  const signinHref = carryQueryToAuthHref('/signin', location.search);
  const signupHref = carryQueryToAuthHref('/signup', location.search);

  return (
    <div className="page">
      <main className={mainClassName} style={{ padding: 0 }}>
        <div className="auth-wrap">
          <div className="auth-container-modern" style={containerStyle}>
            <div className="auth-header-card">
              {headerBack && (
                <button
                  type="button"
                  className="auth-header-back"
                  aria-label={headerBack.label || 'Go back'}
                  onClick={headerBack.onClick}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19 12H5" />
                    <path d="m12 19-7-7 7-7" />
                  </svg>
                </button>
              )}
              <div className="auth-logo-box">
                <img
                  src="/icon-192-maskable.png"
                  alt="Bansify Accounts"
                  className="auth-logo-img"
                  width={56}
                  height={56}
                />
              </div>
              <h1
                className="auth-header-title"
                id={subtitleId === 'google-message' ? 'google-title' : undefined}
              >
                {title}
              </h1>
              {subtitle && (
                <p
                  className="auth-header-desc"
                  id={subtitleId}
                  role={subtitleId === 'google-message' || subtitleId === 'verification-status' ? 'status' : undefined}
                  aria-live={subtitleId === 'verification-status' ? 'polite' : undefined}
                  data-nosnippet={subtitleNoSnippet ? '' : undefined}
                >
                  {subtitle}
                </p>
              )}
            </div>

            {activeTab && !hideTabs && (
              <div className="auth-nav-tabs" id="auth-switcher-tabs" data-nosnippet>
                <Link
                  to={signinHref}
                  className={`auth-tab-btn${activeTab === 'signin' ? ' active' : ''}`}
                >
                  Sign In
                </Link>
                <Link
                  to={signupHref}
                  className={`auth-tab-btn${activeTab === 'signup' ? ' active' : ''}`}
                >
                  Create New
                </Link>
              </div>
            )}

            {children}

            {showBottomBranding && (
              <div className="auth-info-card" data-nosnippet>
                <p className="auth-terms-text">
                  By using{' '}
                  <a
                    href={`https://${BANSIFY_CONFIG.APP_DOMAIN}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="accent-link"
                  >
                    Bansify Accounts
                  </a>
                  , you agree to our{' '}
                  <Link to="/terms" className="accent-link">
                    Terms of Service
                  </Link>{' '}
                  &amp;{' '}
                  <Link to="/privacy" className="accent-link">
                    Privacy Policy
                  </Link>
                  .
                </p>
                <div className="auth-divider-line" />
                <div className="auth-atmanirbhar-text">
                  Made in India ❤️ Made For India
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
