import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BANSIFY_CONFIG } from '../lib/config.ts';

const domain = BANSIFY_CONFIG.APP_DOMAIN;

export interface TocItem {
  id: string;
  label: string;
}

interface LegalLayoutProps {
  pageTitle: string;
  activeTab: 'privacy' | 'terms';
  badge: string;
  heroTitle: string;
  heroMeta: ReactNode;
  introTitle: string;
  introDesc: string;
  toc: TocItem[];
  children: ReactNode;
}

export function LegalLayout({
  pageTitle,
  activeTab,
  badge,
  heroTitle,
  heroMeta,
  introTitle,
  introDesc,
  toc,
  children,
}: LegalLayoutProps) {
  const [activeId, setActiveId] = useState<string>(toc[0]?.id || '');

  useEffect(() => {
    document.title = pageTitle;
    document.body.classList.add('auth-legacy-page', 'legal-page');
    return () => {
      document.body.classList.remove('auth-legacy-page', 'legal-page');
    };
  }, [pageTitle]);

  useEffect(() => {
    const ids = toc.map((t) => t.id);
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0.05 },
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, [toc]);

  return (
    <>
      <header className="legal-nav">
        <div className="legal-nav-inner">
          <Link to="/signin" className="legal-brand">
            <img src="/icon-192.png" alt="Bansify" className="legal-brand-logo" />
            <span className="legal-brand-name">Bansify</span>
            <span className="legal-brand-divider">/</span>
            <span className="legal-brand-sub">Privacy &amp; Terms</span>
          </Link>

          <nav className="legal-nav-tabs">
            <Link
              to="/privacy"
              className={`legal-nav-tab${activeTab === 'privacy' ? ' active' : ''}`}
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms"
              className={`legal-nav-tab${activeTab === 'terms' ? ' active' : ''}`}
            >
              Terms of Service
            </Link>
          </nav>

          <div className="legal-nav-actions">
            <Link to="/me" className="legal-btn-account">
              <span>My Account</span>
              <span style={{ fontSize: 11 }}>→</span>
            </Link>
          </div>
        </div>
      </header>

      <section className="legal-hero">
        <div className="legal-hero-inner">
          <div className="legal-badge-pill">
            <span>{badge}</span>
          </div>
          <h1 className="legal-hero-title">{heroTitle}</h1>
          <div className="legal-hero-meta">{heroMeta}</div>

          <div className="legal-intro-card">
            <p style={{ margin: '0 0 10px', fontWeight: 600 }}>{introTitle}</p>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13.5px' }}>
              {introDesc}
            </p>
          </div>
        </div>
      </section>

      <div className="legal-body">
        <aside className="legal-toc">
          <div className="legal-toc-title">On This Page</div>
          <ul className="legal-toc-list">
            {toc.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={`legal-toc-link${activeId === item.id ? ' active' : ''}`}
                  onClick={() => setActiveId(item.id)}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </aside>

        <main className="legal-content">{children}</main>
      </div>

      <footer className="legal-footer">
        <div className="legal-footer-inner">
          <div className="legal-footer-links">
            <Link
              to="/privacy"
              className="legal-footer-link"
              style={
                activeTab === 'privacy'
                  ? { color: 'var(--accent)', fontWeight: 700 }
                  : undefined
              }
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms"
              className="legal-footer-link"
              style={
                activeTab === 'terms'
                  ? { color: 'var(--accent)', fontWeight: 700 }
                  : undefined
              }
            >
              Terms of Service
            </Link>
            <Link to="/signin" className="legal-footer-link">
              Sign In
            </Link>
            <Link to="/signup" className="legal-footer-link">
              Create Account
            </Link>
            <Link to="/me" className="legal-footer-link">
              My Account
            </Link>
          </div>

          <div className="auth-divider-line" style={{ maxWidth: 480 }} />

          <div className="legal-footer-branding">
            <a
              href={`https://${domain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="accent-link"
            >
              Bansify Accounts
            </a>{' '}
            is developed and operated by{' '}
            <a
              href={`https://${domain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="accent-link"
            >
              Bansify
            </a>
            . If you have any questions or concerns, please{' '}
            <a href={`mailto:support@${domain}`} className="accent-link">
              contact us
            </a>
            .
          </div>

          <div style={{ fontSize: '11.5px', color: 'var(--text-faint)' }}>
            © 2026 Bansify. All rights reserved.
          </div>
        </div>
      </footer>
    </>
  );
}
