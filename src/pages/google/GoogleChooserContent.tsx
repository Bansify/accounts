import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { bansifyEmail } from '../../lib/config.ts';

export interface GoogleLinkedAccount {
  id: string;
  username: string;
  first_name?: string;
  last_name?: string;
  avatar_url?: string | null;
  signed_in?: boolean;
  authuser?: number | null;
}

const AVATAR_COLORS = [
  '#9334a6', '#0b57d0', '#0d652d', '#c5221f', '#00639b', '#b06000', '#7627bb', '#185abc',
];

function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initialsFor(account: GoogleLinkedAccount): string {
  const full = `${account.first_name || ''} ${account.last_name || ''}`.trim() || account.username;
  const parts = full.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return full.slice(0, 1).toUpperCase() || '?';
}

function GoogleAccountAvatar({ account }: { account: GoogleLinkedAccount }) {
  const [imgFailed, setImgFailed] = useState(false);
  const bg = avatarColor(account.username || account.id);
  const showImg = Boolean(account.avatar_url && !imgFailed);

  return (
    <span className="google-chooser-avatar" style={{ background: bg }} aria-hidden="true">
      {showImg ? (
        <img
          src={account.avatar_url!}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      ) : (
        initialsFor(account)
      )}
    </span>
  );
}

interface GoogleChooserContentProps {
  accounts: GoogleLinkedAccount[];
  maxPerGoogle: number;
  canCreate: boolean;
  busyAction: string | null;
  onAddNew: () => void;
}

export function GoogleChooserContent({
  accounts,
  maxPerGoogle,
  canCreate,
  busyAction,
  onAddNew,
}: GoogleChooserContentProps) {
  const signedInAccounts = accounts.filter((a) => Boolean(a.signed_in));
  const signedOutAccounts = accounts.filter((a) => !a.signed_in);

  const renderGroup = (
    items: GoogleLinkedAccount[],
    label: string,
    statusLabel: string,
    groupKey: string,
    isSignedIn: boolean,
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="google-chooser-group" data-group={groupKey}>
        <div className="google-chooser-label">{label}</div>
        <div className="chooser-list" aria-label={label}>
          {items.map((account) => {
            const name =
              `${account.first_name || ''} ${account.last_name || ''}`.trim() || account.username;
            const busyThis = busyAction === `select:${account.id}`;
            return (
              <button
                key={account.id}
                type="submit"
                name="account_id"
                value={account.id}
                className={`chooser-row google-chooser-card${isSignedIn ? ' is-signed-in' : ''}`}
                disabled={Boolean(busyAction)}
                aria-busy={busyThis ? 'true' : undefined}
              >
                <GoogleAccountAvatar account={account} />
                <span className="chooser-meta google-chooser-meta">
                  <span className="chooser-name">
                    {busyThis ? 'Signing in...' : name}
                  </span>
                  <span className="chooser-email">{bansifyEmail(account.username)}</span>
                  <span className={`google-chooser-sub${isSignedIn ? ' is-signed-in' : ''}`}>
                    {busyThis ? 'Continuing to your account...' : statusLabel}
                  </span>
                </span>
                <span className="google-chooser-chevron" aria-hidden="true">
                  <Icon name="chevron_right" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      <div id="google-account-list" className="google-chooser-groups" aria-label="Linked Bansify accounts">
        {renderGroup(
          signedInAccounts,
          'Signed in',
          'Signed in on this browser',
          'signed-in',
          true,
        )}
        {renderGroup(
          signedOutAccounts,
          'Not signed in',
          'Tap to continue',
          'signed-out',
          false,
        )}
      </div>

      <div className="google-add-section">
        <button
          type="button"
          className={`chooser-row chooser-add google-chooser-add${canCreate ? '' : ' is-disabled'}`}
          id="google-add-new"
          disabled={!canCreate}
          aria-disabled={canCreate ? 'false' : 'true'}
          onClick={onAddNew}
        >
          <span className="acct-plus" aria-hidden="true">
            <Icon name="person_add" />
          </span>
          <span className="chooser-meta google-chooser-meta">
            <span className="chooser-name">Add new account</span>
            <span className="google-chooser-sub">
              {canCreate
                ? `Create a new account (${accounts.length}/${maxPerGoogle} linked)`
                : `Limit reached (${accounts.length}/${maxPerGoogle} linked)`}
            </span>
          </span>
          {canCreate && (
            <span className="google-chooser-chevron" aria-hidden="true">
              <Icon name="chevron_right" />
            </span>
          )}
        </button>

        {!canCreate && (
          <p className="google-limit-note" role="status" id="google-limit-note">
            <Icon name="info" />
            <span>
              Maximum {maxPerGoogle} Bansify Accounts can be linked to one Google account.
            </span>
          </p>
        )}
      </div>
    </>
  );
}
