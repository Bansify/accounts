import { Link } from 'react-router-dom';
import { BANSIFY_CONFIG } from '../lib/config.ts';
import { LegalLayout } from './LegalLayout.tsx';
import type { TocItem } from './LegalLayout.tsx';

const domain = BANSIFY_CONFIG.APP_DOMAIN;

const TERMS_TOC: TocItem[] = [
  { id: 'welcome', label: '1. Welcome to Bansify' },
  { id: 'eligibility', label: '2. Account Creation & Age' },
  { id: 'relationship', label: '3. Your Relationship with Us' },
  { id: 'conduct', label: '4. Code of Conduct & Rules' },
  { id: 'content', label: '5. Your Content & Rights' },
  { id: 'oauth-terms', label: '6. OAuth & Ecosystem Apps' },
  { id: 'warranty', label: '7. Warranties & Liability' },
  { id: 'termination', label: '8. Suspension & Termination' },
  { id: 'disputes', label: '9. Indian Law & Contact' },
];

export function TermsPage() {
  return (
    <LegalLayout
      pageTitle="Bansify Account - Terms"
      activeTab="terms"
      badge="📜 Bansify User Agreement"
      heroTitle="Bansify Terms of Service"
      heroMeta={
        <>
          <span>
            <strong>Effective:</strong> October 10, 2026
          </span>
          <span>•</span>
          <span>
            <strong>Applies to:</strong> All Bansify Services &amp; Accounts
          </span>
          <span>•</span>
          <span>
            Governed by laws of <strong>India</strong>
          </span>
        </>
      }
      introTitle="We know it’s tempting to skip these Terms of Service, but it’s important to establish what you can expect from us as you use Bansify services, and what we expect from you."
      introDesc="These Terms of Service reflect how Bansify operates, the laws that apply to our company, and principles we believe have always been true. Understanding them helps you make informed choices while using your Bansify Account."
      toc={TERMS_TOC}
    >
      <section id="welcome" className="legal-section">
        <div className="legal-section-tag">Section 1</div>
        <h2 className="legal-section-title">1. Welcome to Bansify</h2>
        <p className="legal-text">
          These Terms of Service (&quot;Terms&quot;) constitute a legally binding agreement between
          you and <strong>Bansify</strong> (&quot;Bansify&quot;, &quot;we&quot;, &quot;us&quot;,
          or &quot;our&quot;), regarding your use of Bansify Accounts (
          <code>{`accounts.${domain}`}</code>) and related ecosystem applications (Bansify Mail,
          ClashDrive, GrixChat, Notes, Calendar, and developer OAuth APIs).
        </p>
        <div className="legal-callout">
          <div className="legal-callout-icon">🤝</div>
          <div className="legal-callout-content">
            <div className="legal-callout-title">The Essence of Our Agreement</div>
            <p className="legal-callout-body">
              By creating a Bansify Account or signing into any Bansify service, you agree to these
              Terms. If you do not agree, you should not access or use our services.
            </p>
          </div>
        </div>
      </section>

      <section id="eligibility" className="legal-section">
        <div className="legal-section-tag">Section 2</div>
        <h2 className="legal-section-title">2. Account Creation &amp; Age Requirements</h2>
        <p className="legal-text">
          To access the full suite of Bansify services, you must create a Bansify Account. Here is
          what is required:
        </p>
        <ul className="legal-list">
          <li>
            <strong>Age Requirement:</strong> You must be at least 13 years old (or the minimum
            legal age required in your country) to create a Bansify Account. If you are under the
            age of majority in your jurisdiction, you must have parental or guardian permission.
          </li>
          <li>
            <strong>Unique Identity:</strong> Your account identifier (e.g. <code>username</code>)
            must be unique. Your unified email address will be <code>{`username@${domain}`}</code>.
          </li>
          <li>
            <strong>Accurate Information:</strong> You agree to provide accurate information and
            maintain an up-to-date recovery email or phone number to ensure you do not lose account
            access.
          </li>
          <li>
            <strong>Credential Confidentiality:</strong> You are solely responsible for
            maintaining the security of your password and active sessions. Never share your
            credentials with third parties.
          </li>
        </ul>
      </section>

      <section id="relationship" className="legal-section">
        <div className="legal-section-tag">Section 3</div>
        <h2 className="legal-section-title">3. Your Relationship with Bansify</h2>
        <p className="legal-text">
          Bansify provides a single unified digital account that works across all current and future
          Bansify applications.
        </p>

        <div className="legal-grid">
          <div className="legal-card">
            <div className="legal-card-icon">⚡</div>
            <h3 className="legal-card-title">Continuous Improvement</h3>
            <p className="legal-card-desc">
              We constantly innovate, adding features, improving performance, and patching security
              vulnerabilities to give you the best experience.
            </p>
          </div>

          <div className="legal-card">
            <div className="legal-card-icon">🔒</div>
            <h3 className="legal-card-title">Privacy Protection</h3>
            <p className="legal-card-desc">
              We respect your privacy as detailed in our{' '}
              <Link to="/privacy" className="accent-link">
                Privacy Policy
              </Link>
              . We never sell your personal data.
            </p>
          </div>

          <div className="legal-card">
            <div className="legal-card-icon">🇮🇳</div>
            <h3 className="legal-card-title">Sovereign &amp; Free Tier</h3>
            <p className="legal-card-desc">
              Built to provide fast, private, and reliable digital services for everyday users and
              developers worldwide.
            </p>
          </div>
        </div>
      </section>

      <section id="conduct" className="legal-section">
        <div className="legal-section-tag">Section 4</div>
        <h2 className="legal-section-title">4. Code of Conduct &amp; Permitted Use</h2>
        <p className="legal-text">
          We want Bansify services to remain safe, open, and trustworthy for all members of our
          community. You agree that you will not:
        </p>
        <ul className="legal-list">
          <li>
            Use Bansify Accounts or Mail for sending bulk unsolicited spam, phishing scams, or
            deceptive messages.
          </li>
          <li>
            Attempt to breach, probe, or compromise the security, infrastructure, or authentication
            layers of Bansify servers.
          </li>
          <li>
            Impersonate another individual, organization, or brand without legal authorization.
          </li>
          <li>
            Distribute malicious software, spyware, viruses, or any code designed to interrupt or
            damage digital infrastructure.
          </li>
          <li>
            Use automated bots or scrapers to generate fake accounts or overwhelm system rate
            limits.
          </li>
        </ul>
      </section>

      <section id="content" className="legal-section">
        <div className="legal-section-tag">Section 5</div>
        <h2 className="legal-section-title">5. Your Content &amp; Intellectual Property</h2>
        <p className="legal-text">
          Some of our services (like Bansify Mail, ClashDrive, and GrixChat) allow you to create,
          store, or transmit content.
        </p>
        <div className="legal-callout">
          <div className="legal-callout-icon">📁</div>
          <div className="legal-callout-content">
            <div className="legal-callout-title">You Retain Ownership</div>
            <p className="legal-callout-body">
              You own all intellectual property rights in the content you store or send. Bansify does{' '}
              <strong>not</strong> claim ownership over your files, messages, or documents.
            </p>
          </div>
        </div>
        <p className="legal-text">
          You grant Bansify only the strictly necessary, limited technical license to host, store,
          transfer, and display your content solely for the purpose of operating the services at
          your direction.
        </p>
      </section>

      <section id="oauth-terms" className="legal-section">
        <div className="legal-section-tag">Section 6</div>
        <h2 className="legal-section-title">6. OAuth 2.0 &amp; Ecosystem Applications</h2>
        <p className="legal-text">
          Bansify Accounts functions as an OAuth 2.0 identity provider (&quot;Sign in with
          Bansify&quot;):
        </p>
        <ul className="legal-list">
          <li>
            <strong>Explicit Consent:</strong> Third-party apps cannot access your profile, email,
            or data without your clear, affirmative consent via the consent screen.
          </li>
          <li>
            <strong>Revocation at Any Time:</strong> You can inspect authorized applications and
            revoke tokens instantly at{' '}
            <Link to="/me" className="accent-link">
              My Account → Connected Apps
            </Link>
            .
          </li>
          <li>
            <strong>Developer Responsibility:</strong> Third-party application developers must
            comply with Bansify API guidelines and adhere to strict privacy practices.
          </li>
        </ul>
      </section>

      <section id="warranty" className="legal-section">
        <div className="legal-section-tag">Section 7</div>
        <h2 className="legal-section-title">7. Warranties &amp; Limitation of Liability</h2>
        <p className="legal-text">
          We provide our services using a commercially reasonable level of skill and care. However,
          to the extent permitted by applicable law:
        </p>
        <ul className="legal-list">
          <li>
            Services are provided on an &quot;AS IS&quot; and &quot;AS AVAILABLE&quot; basis without
            warranties of any kind, whether express or implied.
          </li>
          <li>
            Bansify is not liable for indirect, incidental, special, consequential, or punitive
            damages resulting from loss of data, service interruptions, or unauthorized account
            access beyond our reasonable control.
          </li>
        </ul>
      </section>

      <section id="termination" className="legal-section">
        <div className="legal-section-tag">Section 8</div>
        <h2 className="legal-section-title">8. Suspension &amp; Termination</h2>
        <p className="legal-text">
          You may stop using our services and delete your Bansify Account at any time. Bansify
          reserves the right to suspend or terminate accounts that:
        </p>
        <ul className="legal-list">
          <li>
            Repeatedly or materially violate these Terms of Service or our acceptable use
            guidelines.
          </li>
          <li>
            Engage in illegal activity, fraud, or intentional harassment of other users.
          </li>
          <li>
            Are required to be suspended to comply with a legal requirement or court order.
          </li>
        </ul>
        <p className="legal-text">
          Except where prohibited by law or urgent security necessity, we will provide reasonable
          advance notice before suspending or closing your account.
        </p>
      </section>

      <section id="disputes" className="legal-section">
        <div className="legal-section-tag">Section 9</div>
        <h2 className="legal-section-title">9. Indian Law, Jurisdiction &amp; Contact</h2>
        <p className="legal-text">
          These Terms are governed by and construed in accordance with the laws of{' '}
          <strong>India</strong>, without regard to conflict of law principles. Any dispute arising
          under these Terms shall be subject to the exclusive jurisdiction of the competent courts in
          Rajasthan, India.
        </p>
        <div className="legal-card" style={{ marginTop: 14 }}>
          <h3 className="legal-card-title">Bansify - Legal Department</h3>
          <p className="legal-card-desc">
            Support &amp; Inquiries:{' '}
            <a href={`mailto:support@${domain}`} className="accent-link">
              {`support@${domain}`}
            </a>
            <br />
            Official Portal:{' '}
            <a
              href={`https://${domain}`}
              target="_blank"
              rel="noopener noreferrer"
              className="accent-link"
            >
              {domain}
            </a>
            <br />
            Registered Office: Rajasthan, India
          </p>
        </div>
      </section>
    </LegalLayout>
  );
}
