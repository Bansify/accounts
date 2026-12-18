import { useState } from 'react';
import {
  MAX_ACCOUNTS,
  addAccountHref,
  initialsFor,
  safeNextUrl,
  signOutAccount,
  switchToAccount,
} from '../../lib/accounts.ts';
import type { AccountSummary, AccountsState } from '../../lib/accounts.ts';
import { isInternalAccountHubPath, mePathForAuthuser } from '../../lib/authuser.ts';
import { toast } from '../../lib/common.ts';

interface AccountChooserProps {
  initialState: AccountsState;
  nextParam: string;
  onEmpty: () => void;
}

function destAfterPick(nextParam: string, authuser = 0): string {
  const fallback = mePathForAuthuser(authuser);
  if (!nextParam || isInternalAccountHubPath(nextParam)) return fallback;
  return safeNextUrl(nextParam, fallback);
}

export function AccountChooser({
  initialState,
  nextParam,
  onEmpty,
}: AccountChooserProps) {
  const [state, setState] = useState<AccountsState>(initialState);
  const [busySlotId, setBusySlotId] = useState<string | null>(null);

  async function handlePick(slotId: string) {
    setBusySlotId(slotId);
    const sw = await switchToAccount(slotId);
    if (!sw.ok) {
      toast(sw.error || 'Could not open this account. Try signing in again.', 'error');
      if (sw.status === 409) {
        location.href = addAccountHref(nextParam);
        return;
      }
      setBusySlotId(null);
      return;
    }
    location.href = destAfterPick(nextParam, sw.authuser ?? 0);
  }

  async function handleSignOut(e: React.MouseEvent, slotId: string) {
    e.stopPropagation();
    setBusySlotId(slotId);
    const out = await signOutAccount(slotId);
    if (!out.ok) {
      setBusySlotId(null);
      toast(out.error || 'Could not sign out of that account.', 'error');
      return;
    }
    const nextState: AccountsState = {
      activeId: out.activeId ?? null,
      authuser: out.authuser ?? 0,
      accounts: out.accounts || [],
    };
    setBusySlotId(null);
    setState(nextState);
    if (nextState.accounts.length === 0) {
      onEmpty();
    }
  }

  function goAddAnother() {
    if (state.accounts.length >= MAX_ACCOUNTS) {
      toast(
        `Maximum ${MAX_ACCOUNTS} accounts can stay signed in on one browser. Sign out of one first.`,
        'error',
      );
      return;
    }
    location.href = addAccountHref(nextParam);
  }

  return (
    <section id="mode-chooser" style={{ width: '100%' }} data-nosnippet>
      <div id="chooser-list" className="chooser-list">
        {state.accounts.map((a: AccountSummary, idx: number) => {
          const name = `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.username;
          const activeBadge = a.id === state.activeId ? ' · Signed in' : '';
          const authuserIdx = Number.isInteger(a.authuser) ? a.authuser : idx;
          const isBusy = busySlotId === a.id;

          return (
            <div
              key={a.id}
              className="chooser-row"
              style={{ cursor: 'default', gap: 10 }}
            >
              <button
                type="button"
                className="chooser-pick"
                data-id={a.id}
                data-authuser={authuserIdx}
                disabled={isBusy}
                onClick={() => handlePick(a.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flex: 1,
                  minWidth: 0,
                  background: 'none',
                  border: 0,
                  padding: 0,
                  color: 'inherit',
                  textAlign: 'left',
                  cursor: 'pointer',
                  font: 'inherit',
                }}
              >
                <span className="avatar sm">{initialsFor(a)}</span>
                <span className="chooser-meta">
                  <span className="chooser-name">
                    {name}
                    {activeBadge && (
                      <span style={{ opacity: 0.65, fontWeight: 400, fontSize: 12 }}>
                        {activeBadge}
                      </span>
                    )}
                  </span>
                  <span className="chooser-email mono">{a.email || a.username}</span>
                </span>
              </button>
              <button
                type="button"
                className="chooser-signout"
                data-signout-id={a.id}
                disabled={isBusy}
                onClick={(e) => handleSignOut(e, a.id)}
                aria-label={`Sign out ${a.email || a.username}`}
                title="Sign out of this account"
                style={{
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  borderRadius: 999,
                  padding: '5px 10px',
                  fontSize: 12,
                  color: 'var(--text-secondary, inherit)',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                Sign out
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className={`chooser-row chooser-add${state.accounts.length >= MAX_ACCOUNTS ? ' is-disabled' : ''}`}
        id="chooser-add"
        onClick={goAddAnother}
      >
        <span className="acct-plus">+</span>
        <span>Add another account</span>
      </button>

      <button
        type="button"
        className="btn-secondary-auth"
        id="chooser-other"
        onClick={goAddAnother}
      >
        <span>Use another account</span>
      </button>
    </section>
  );
}
