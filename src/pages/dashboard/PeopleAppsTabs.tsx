import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { buildEcosystemAppHref } from '../../lib/authuser.ts';
import { buildAppGroups, safeAppUrl } from '../../lib/catalogView.ts';
import type { AppCatalogView } from '../../lib/catalogView.ts';
import { bansifyEmail } from '../../lib/config.ts';
import { fullDate, permissionLabel } from '../../lib/displayData.ts';
import type { AuthorizationsResponse } from '../../lib/store.ts';
import { DataFailureBox } from './DataFailureBox.tsx';
import {
  AppsGridSkeleton,
  DeviceRowsSkeleton,
  InlineTextSkeleton,
} from './Skeletons.tsx';
import type { DialogKind } from './shellConfig.ts';

const ICON_MAP: Record<string, string> = {
  mail: 'mail',
  'hard-drive': 'cloud',
  video: 'videocam',
  store: 'storefront',
  users: 'group',
  play: 'play_circle',
  send: 'send',
  'message-circle': 'chat',
  calendar: 'calendar_month',
  'file-text': 'description',
};

function AppInfoHeader({ app }: { app: AppCatalogView }) {
  return (
    <div className="device-info">
      <div className="device-icon">
        <Icon name={ICON_MAP[app.icon || ''] || 'apps'} />
      </div>
      <div>
        <div className="device-name">{app.name || app.id}</div>
        <div className="device-meta">{app.description || ''}</div>
      </div>
    </div>
  );
}

interface PeopleTabProps {
  visible: boolean;
  user: UserProfile;
  authData: AuthorizationsResponse | null;
  authError: boolean;
  onRetry: () => Promise<void> | void;
}

export function PeopleTab({ visible, user, authData, authError, onRetry }: PeopleTabProps) {
  const email = bansifyEmail(user.username);
  const groups = authData ? buildAppGroups(authData) : null;

  return (
    <section
      className={`me-section${visible ? '' : ' hidden'}`}
      id="section-people"
      data-shell-tab="removed"
    >
      <div className="me-section-label">Contacts &amp; connections</div>
      <h1 className="me-section-title">People &amp; sharing</h1>

      <div className="card">
        <div className="card-header-row">
          <div>
            <div className="card-title">
              <Icon name="contacts" /> Bansify Contacts
            </div>
            <div className="card-subtitle">Contacts is not available in Accounts yet.</div>
          </div>
          <span className="tag">Coming soon</span>
        </div>
        <div className="text-sm text-muted">
          Bansify Contacts is in development. No contact sync, storage or sharing controls are
          available here.
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <Icon name="share" /> Sharing
        </div>
        <div className="card-subtitle">Your shared account identity and connected products.</div>
        <div className="info-row">
          <span className="setting-icon">
            <Icon name="alternate_email" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Your Bansify email</span>
            <span className="setting-value mono" id="people-email">
              {email}
            </span>
          </span>
        </div>
        <div className="info-row">
          <span className="setting-icon">
            <Icon name="group" />
          </span>
          <span className="setting-main">
            <span className="setting-label">Products connected</span>
            <span className="setting-value" id="people-apps-count">
              {authError ? (
                <DataFailureBox onRetry={onRetry} />
              ) : !groups ? (
                <InlineTextSkeleton width="260px" />
              ) : (
                `${groups.included.length} included identity services · ${groups.connected.length} optional app grants. Inclusion is not a mailbox or service-availability guarantee.`
              )}
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

interface AppsTabProps {
  visible: boolean;
  authuser: number;
  authData: AuthorizationsResponse | null;
  authError: boolean;
  onRetry: () => Promise<void> | void;
  onOpenDialog: (dialog: DialogKind) => void;
}

export function AppsTab({
  visible,
  authuser,
  authData,
  authError,
  onRetry,
  onOpenDialog,
}: AppsTabProps) {
  const groups = authData ? buildAppGroups(authData) : null;

  return (
    <section
      className={`me-section${visible ? '' : ' hidden'}`}
      id="section-apps"
      data-shell-tab="removed"
    >
      <div className="me-section-label">Third-party apps &amp; services</div>
      <h1 className="me-section-title">Connected apps</h1>

      <div className="card">
        <div className="card-title">Bansify Services</div>
        <div className="card-subtitle">
          Included identity services, not optional OAuth grants. Availability and mailbox
          provisioning are not confirmed here. Included identity access cannot be disconnected
          separately.
        </div>
        <div className="device-list" id="bansify-services-list">
          {authError ? (
            <DataFailureBox onRetry={onRetry} />
          ) : !groups ? (
            <DeviceRowsSkeleton count={2} />
          ) : groups.included.length === 0 ? (
            <p>No included services were returned.</p>
          ) : (
            groups.included.map((app) => {
              const development = app.id === 'gothwad-contacts';
              const url = safeAppUrl(app.url);
              return (
                <div className="device" key={app.id}>
                  <AppInfoHeader app={app} />
                  <div className="app-access">
                    <span className="tag">
                      {development ? 'In development' : 'Included identity service'}
                    </span>
                    {!development && url && (
                      <a
                        className="btn btn-text"
                        href={buildEcosystemAppHref(url, authuser)}
                        target="_blank"
                        rel="noopener"
                      >
                        Visit service<span className="sr-only"> (opens a new tab)</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Apps with permission grants</div>
        <div className="card-subtitle">
          Only apps with an actual Accounts permission grant appear here. Review permissions,
          publisher information and disconnect effects before removing access.
        </div>
        <div className="device-list" id="connected-list">
          {authError ? (
            <DataFailureBox onRetry={onRetry} />
          ) : !groups ? (
            <DeviceRowsSkeleton count={2} />
          ) : groups.connected.length === 0 ? (
            <p>No optional apps have a permission grant for this account.</p>
          ) : (
            groups.connected.map((app) => {
              const grant = app.grant;
              return (
                <div className="device app-grant" key={app.id}>
                  <AppInfoHeader app={app} />
                  <details className="app-permissions">
                    <summary>Permissions and connection details</summary>
                    <p>
                      Publisher: {app.publisher || 'Not provided by the app registry'}. A listed
                      publisher name is not independent verification.
                    </p>
                    <ul>
                      {grant?.scopes && grant.scopes.length > 0 ? (
                        grant.scopes.map((scope) => <li key={scope}>{permissionLabel(scope)}</li>)
                      ) : (
                        <li>Permission metadata unavailable</li>
                      )}
                    </ul>
                    <p>
                      Connected: {fullDate(grant?.granted_at)}
                      <br />
                      Last used: {fullDate(grant?.last_used_at)}
                    </p>
                  </details>
                  <button
                    type="button"
                    className="btn btn-text"
                    data-disconnect={app.id}
                    onClick={() => onOpenDialog({ type: 'disconnect-app', app })}
                  >
                    Disconnect app
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Other catalog entries</div>
        <div className="card-subtitle">
          Not connected to this account. A catalog listing is not an availability or
          publisher-verification guarantee.
        </div>
        <div className="apps-grid" id="apps-grid">
          {authError ? (
            <DataFailureBox onRetry={onRetry} />
          ) : !groups ? (
            <AppsGridSkeleton count={3} />
          ) : groups.available.length === 0 ? (
            <p>No other catalog entries.</p>
          ) : (
            groups.available.map((app) => (
              <div className="app-card" key={app.id}>
                <AppInfoHeader app={app} />
                <p className="text-sm text-muted">
                  Not connected. Availability has not been checked.
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
