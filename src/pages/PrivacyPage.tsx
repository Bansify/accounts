import { Link } from 'react-router-dom';
import { BANSIFY_CONFIG } from '../lib/config.ts';
import { LegalLayout } from './LegalLayout.tsx';
import type { TocItem } from './LegalLayout.tsx';

const domain = BANSIFY_CONFIG.APP_DOMAIN;

const PRIVACY_TOC: TocItem[] = [
  { id: 'overview', label: '1. Overview' },
  { id: 'info-we-collect', label: '2. Information We Collect' },
  { id: 'why-we-collect', label: '3. Why We Collect It' },
  { id: 'your-controls', label: '4. Your Privacy Controls' },
  { id: 'sharing', label: '5. Information Sharing & OAuth' },
  { id: 'security', label: '6. Security & Storage' },
  { id: 'deletion', label: '7. Retaining & Deleting Info' },
  { id: 'compliance', label: '8. Compliance & Contact' },
];

export function PrivacyPage() {
  return (
    <LegalLayout
      pageTitle="Bansify Account - Privacy"
      activeTab="privacy"
      badge="🛡️ Bansify Privacy Protection"
      heroTitle="Bansify Privacy Policy"
      heroMeta={
        <>
          <span>
            <strong>Effective:</strong> October 10, 2026
          </span>
          <span>•</span>
          <span>
            <strong>Applies to:</strong> Bansify Accounts &amp; Ecosystem
          </span>
          <span>•</span>
          <span>
            Managed by <strong>Bansify</strong> (India)
          </span>
        </>
      }
      introTitle="When you use Bansify services, you trust us with your information. This Privacy Policy is meant to help you understand what data we collect, why we collect it, and what we do with it."
      introDesc="Just like Google Accounts, your Bansify Account gives you a unified identity to access Mail, Drive, Chat, Notes, Calendar, and connected ecosystem apps with privacy-first standards."
      toc={PRIVACY_TOC}
    >
      <section id="overview" className="legal-section">
        <div className="legal-section-tag">Section 1</div>
        <h2 className="legal-section-title">1. Overview &amp; Core Philosophy</h2>
        <p className="legal-text">
          Bansify Accounts is the central authentication and identity hub developed and operated by{' '}
          <strong>Bansify</strong>. Our mission is to empower internet users worldwide with
          private, reliable, and user-centric digital services.
        </p>
        <div className="legal-callout">
          <div className="legal-callout-icon">💡</div>
          <div className="legal-callout-content">
            <div className="legal-callout-title">In Plain English</div>
            <p className="legal-callout-body">
              We do <strong>not</strong> sell your personal data to advertisers. We do{' '}
              <strong>not</strong> build shadow profiles or track you across the web. Your single
              Bansify identity exists solely to let you securely sign into your Bansify
              applications.
            </p>
          </div>
        </div>
        <p className="legal-text">
          By signing up for or using a Bansify Account, you agree to the collection and use of
          information in accordance with this policy.
        </p>
      </section>

      <section id="info-we-collect" className="legal-section">
        <div className="legal-section-tag">Section 2</div>
        <h2 className="legal-section-title">2. Information We Collect</h2>
        <p className="legal-text">
          We believe in data minimization: we collect only what is strictly necessary to provide
          reliable authentication and security.
        </p>

        <div className="legal-grid">
          <div className="legal-card">
            <div className="legal-card-icon">👤</div>
            <h3 className="legal-card-title">Identity &amp; Profile</h3>
            <p className="legal-card-desc">
              Your chosen username (e.g. <code>username</code> which creates{' '}
              <code>{`username@${domain}`}</code>), display name, and optional date of birth.
            </p>
          </div>

          <div className="legal-card">
            <div className="legal-card-icon">🔑</div>
            <h3 className="legal-card-title">Account Security Data</h3>
            <p className="legal-card-desc">
              Salted cryptographic password hashes when a password is added (we never store
              plain-text passwords), optional recovery email, and phone number. Google-only signup
              does not create a password.
            </p>
          </div>

          <div className="legal-card">
            <div className="legal-card-icon">📱</div>
            <h3 className="legal-card-title">Device &amp; Session Info</h3>
            <p className="legal-card-desc">
              Browser User-Agent, IP address (for approximate city/country location detection and
              fraud alerting), and session timestamps.
            </p>
          </div>

          <div className="legal-card">
            <div className="legal-card-icon">🔗</div>
            <h3 className="legal-card-title">OAuth Authorizations</h3>
            <p className="legal-card-desc">
              Records of applications you explicitly authorized via &quot;Sign in with Bansify&quot;,
              along with granted permission scopes.
            </p>
          </div>
        </div>
      </section>

      <section className="legal-section" aria-labelledby="google-signin-privacy">
        <h2 className="legal-section-title" id="google-signin-privacy">
          Optional Google sign-in
        </h2>
        <p>
          If you choose Google sign-in, Google shares your stable account identifier, email
          verification status, and basic name information with Accounts. We use the identifier to
          connect your Google method to one Bansify user, not to automatically merge accounts with
          matching emails. You choose your Bansify username and explicitly confirm any suggested
          recovery address.
        </p>
        <p>
          We request only openid, email and profile permissions, not access to Gmail messages, Drive
          files or contacts. Provider tokens are processed on the server and are not stored as
          browser credentials. Short-lived authorization proofs expire and are cleaned up as
          authentication flows run. Deleting your Bansify Account removes its linked Google
          identity; it does not delete your Google account.
        </p>
        <p>
          Google-only accounts have no password until you choose Add password in Security.
          Password recovery requires an added password and a verified recovery address. Using the
          same Google mailbox is not an independent fallback if you lose Google access. Google-only
          security changes currently require verification with the linked Google account.
        </p>
      </section>

      <section id="why-we-collect" className="legal-section">
        <div className="legal-section-tag">Section 3</div>
        <h2 className="legal-section-title">3. Why We Collect It</h2>
        <p className="legal-text">
          We use the information we collect for the following concrete purposes:
        </p>
        <ul className="legal-list">
          <li>
            <strong>Provide Single Sign-On (SSO):</strong> Allowing you to sign in once and
            effortlessly access Bansify Mail, ClashDrive, GrixChat, Notes, and Calendar without
            repeatedly entering credentials.
          </li>
          <li>
            <strong>Protect against account takeover &amp; abuse:</strong> Detecting credential
            stuffing, brute-force attempts, and suspicious logins from unrecognized devices.
          </li>
          <li>
            <strong>Account recovery:</strong> Helping you securely reset your password via your
            verified recovery email or phone number if you forget it.
          </li>
          <li>
            <strong>OAuth 2.0 Identity Provider:</strong> Providing trusted consent flows so
            third-party or internal apps can verify your identity without ever seeing your password.
          </li>
        </ul>
      </section>

      <section id="your-controls" className="legal-section">
        <div className="legal-section-tag">Section 4</div>
        <h2 className="legal-section-title">4. Your Privacy Controls</h2>
        <p className="legal-text">
          You have full authority over your Bansify Account data. You can access these tools at any
          time directly in your dashboard:
        </p>

        <div className="legal-controls-card">
          <div className="legal-controls-info">
            <div className="legal-controls-title">Take a Privacy Checkup</div>
            <p className="legal-controls-desc">
              Review active device sessions, change your password, and revoke access for apps you no
              longer use.
            </p>
          </div>
          <Link to="/me" className="legal-controls-btn">
            Go to My Account →
          </Link>
        </div>

        <ul className="legal-list">
          <li>
            <strong>Device Management:</strong> View all computers, phones, and tablets logged into
            your account, and revoke any session remotely with one click.
          </li>
          <li>
            <strong>Connected Apps:</strong> Inspect which apps have access to your profile and
            revoke their OAuth tokens anytime.
          </li>
          <li>
            <strong>Profile Updates:</strong> Edit your display name, recovery email, and security
            credentials whenever needed.
          </li>
        </ul>
      </section>

      <section id="sharing" className="legal-section">
        <div className="legal-section-tag">Section 5</div>
        <h2 className="legal-section-title">5. Information Sharing &amp; OAuth</h2>
        <p className="legal-text">
          We do not share your personal information with companies, organizations, or individuals
          outside of Bansify except in the following limited circumstances:
        </p>
        <ul className="legal-list">
          <li>
            <strong>With your explicit consent (OAuth 2.0):</strong> When you click
            &quot;Authorize&quot; on the Bansify OAuth consent screen, we only share the specific
            profile attributes you approved (e.g. your username and email) with that application.
          </li>
          <li>
            <strong>Legal obligations:</strong> When required by applicable Indian laws, lawful
            court orders, or enforceable governmental requests.
          </li>
          <li>
            <strong>System safety:</strong> To detect, prevent, or address fraud, technical issues,
            or security threats to the Bansify network.
          </li>
        </ul>
      </section>

      <section id="security" className="legal-section">
        <div className="legal-section-tag">Section 6</div>
        <h2 className="legal-section-title">6. Security &amp; Storage Architecture</h2>
        <p className="legal-text">
          Bansify Accounts is built with enterprise-grade security practices from the ground up:
        </p>
        <ul className="legal-list">
          <li>
            <strong>TLS / HTTPS Encryption:</strong> All communications between your browser, our
            Cloudflare edge nodes, and database are encrypted in transit.
          </li>
          <li>
            <strong>HttpOnly, Secure Cookies &amp; PKCE:</strong> We use cryptographic Proof Key
            for Code Exchange (PKCE) for OAuth 2.0 and HttpOnly JWT cookies to prevent cross-site
            scripting (XSS) token theft.
          </li>
          <li>
            <strong>Row Level Security (RLS):</strong> Our database enforces strict row-level
            isolation so users can only ever access their own profile and session data.
          </li>
          <li>
            <strong>Zero Budget &amp; Sovereign Infrastructure:</strong> Designed to run securely
            on distributed edge infrastructure with Indian data residency principles.
          </li>
        </ul>
      </section>

      <section id="deletion" className="legal-section">
        <div className="legal-section-tag">Section 7</div>
        <h2 className="legal-section-title">7. Retaining &amp; Deleting Your Information</h2>
        <p className="legal-text">
          We retain your account data for as long as your account is active. You may request account
          deletion or data export at any time. When you delete your account:
        </p>
        <ul className="legal-list">
          <li>Your profile and active sessions are permanently expunged from our database.</li>
          <li>All active OAuth refresh tokens and app authorizations are immediately revoked.</li>
          <li>
            Associated ecosystem data (Mail, Drive, Chat) follows the respective application
            retention schedule.
          </li>
        </ul>
      </section>

      <section id="compliance" className="legal-section">
        <div className="legal-section-tag">Section 8</div>
        <h2 className="legal-section-title">8. Compliance &amp; Contact</h2>
        <p className="legal-text">
          Bansify is proudly an Indian venture building sovereign technology infrastructure. We
          respect India&apos;s Digital Personal Data Protection Act (DPDP Act) and international
          privacy guidelines.
        </p>
        <p className="legal-text">
          If you have questions about this Privacy Policy, your rights, or wish to contact our Data
          Protection Officer:
        </p>
        <div className="legal-card" style={{ marginTop: 14 }}>
          <h3 className="legal-card-title">Bansify - Privacy Support</h3>
          <p className="legal-card-desc">
            Email:{' '}
            <a href={`mailto:support@${domain}`} className="accent-link">
              {`support@${domain}`}
            </a>
            <br />
            Website:{' '}
            <a
              href={`https://${domain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="accent-link"
            >
              {domain}
            </a>
            <br />
            Location: Rajasthan, India
          </p>
        </div>
      </section>
    </LegalLayout>
  );
}
