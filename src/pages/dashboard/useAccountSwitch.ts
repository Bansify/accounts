import { useCallback, useRef } from 'react';
import { addAccountHref, signOutAccount, switchToAccount } from '../../lib/accounts.ts';
import type { AccountSummary, UserProfile } from '../../lib/accounts.ts';
import { mePathForAuthuser } from '../../lib/authuser.ts';
import { signOut, toast } from '../../lib/common.ts';
import { clearCachedSyncToken } from '../../lib/syncPinApi.ts';
import { bindViewAccount } from '../../lib/viewContext.ts';
import type { DialogKind, ParentSectionId, ShellTabId } from './shellConfig.ts';

interface UseAccountSwitchOptions {
  userRef: React.RefObject<UserProfile | null>;
  authuserRef: React.RefObject<number>;
  accountsRef: React.RefObject<AccountSummary[]>;
  entitlementsRef?: React.RefObject<{ hasPlus: boolean; hasVerifiedBadge: boolean }>;
  activeSection: ParentSectionId;
  activeSlot: string | null;
  setUser: (u: UserProfile) => void;
  setAuthuser: (idx: number) => void;
  setActiveSlot: (slot: string | null) => void;
  setAccounts: (accounts: AccountSummary[]) => void;
  setDialog: (d: DialogKind | null) => void;
  resetAllSectionData: () => void;
  loadSectionData: (section: ParentSectionId, user: UserProfile, force?: boolean) => Promise<void>;
  syncMeBrowserUrl: (authuser: number, opts?: { push?: boolean }) => void;
  navigateSection: (
    section: ParentSectionId,
    opts?: { shellTab?: ShellTabId; focus?: boolean; target?: string; dialog?: DialogKind },
  ) => void;
}

interface AccountMenuController {
  isOpen?: () => boolean;
  close: () => void;
  open: (state: Record<string, unknown>, opts: Record<string, unknown>) => void;
}

declare global {
  interface Window {
    BansifyAccountMenu?: AccountMenuController;
    GothwadAccountMenu?: AccountMenuController;
  }
}

let accountMenuPromise: Promise<AccountMenuController | null> | null = null;

function loadAccountMenu(): Promise<AccountMenuController | null> {
  const existing = window.BansifyAccountMenu || window.GothwadAccountMenu;
  if (existing && typeof existing.open === 'function') {
    return Promise.resolve(existing);
  }
  if (accountMenuPromise) return accountMenuPromise;

  accountMenuPromise = new Promise<AccountMenuController | null>((resolve) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = '/widget/account-menu.js';
    script.onload = () => {
      const controller = window.BansifyAccountMenu || window.GothwadAccountMenu || null;
      if (!controller) accountMenuPromise = null;
      resolve(controller);
    };
    script.onerror = () => {
      accountMenuPromise = null;
      script.remove();
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return accountMenuPromise;
}

export function useAccountSwitch({
  userRef,
  authuserRef,
  accountsRef,
  entitlementsRef,
  activeSection,
  activeSlot,
  setUser,
  setAuthuser,
  setActiveSlot,
  setAccounts,
  setDialog,
  resetAllSectionData,
  loadSectionData,
  syncMeBrowserUrl,
  navigateSection,
}: UseAccountSwitchOptions) {
  const switchSequenceRef = useRef(0);

  const switchAccountInPlace = useCallback(
    async (targetAccount: { id?: string; authuser?: number; username?: string }, updateHistory = true) => {
      const targetIdx = Number.isInteger(targetAccount.authuser) ? Number(targetAccount.authuser) : 0;
      if (targetAccount.id === activeSlot && targetAccount.username === userRef.current?.username) {
        syncMeBrowserUrl(targetIdx, { push: false });
        return;
      }

      const seq = ++switchSequenceRef.current;
      const previousIndex = authuserRef.current;
      resetAllSectionData();
      setDialog(null);
      if (updateHistory) syncMeBrowserUrl(targetIdx, { push: true });

      const sw = await switchToAccount({ id: targetAccount.id, authuser: targetIdx });
      if (seq !== switchSequenceRef.current) return;

      if (!sw.ok || !sw.user) {
        syncMeBrowserUrl(previousIndex, { push: false });
        if (userRef.current) {
          bindViewAccount(userRef.current, String(previousIndex));
          void loadSectionData(activeSection, userRef.current);
        }
        toast(sw.error || 'Could not switch account', 'error');
        if (sw.status === 409) {
          window.location.href = addAccountHref(mePathForAuthuser(0));
        }
        return;
      }

      const resolvedIdx = Number.isInteger(sw.authuser) ? Number(sw.authuser) : targetIdx;
      syncMeBrowserUrl(resolvedIdx, { push: false });
      setUser(sw.user);
      setAuthuser(resolvedIdx);
      setActiveSlot(sw.activeId || targetAccount.id || null);
      if (Array.isArray(sw.accounts)) setAccounts(sw.accounts);
      bindViewAccount(sw.user, String(resolvedIdx));
      void loadSectionData(activeSection, sw.user, true);
    },
    [
      activeSection,
      activeSlot,
      authuserRef,
      loadSectionData,
      resetAllSectionData,
      setAccounts,
      setActiveSlot,
      setAuthuser,
      setDialog,
      setUser,
      syncMeBrowserUrl,
      userRef,
    ],
  );

  const openAccountSheet = useCallback(
    async (anchorEl?: HTMLElement | null) => {
      if (!userRef.current) return;
      try {
        const controller = await loadAccountMenu();
        if (!controller || typeof controller.open !== 'function') {
          toast('Could not open account switcher.', 'error');
          return;
        }
        if (controller.isOpen?.()) {
          controller.close();
          return;
        }
        controller.open(
          {
            user: userRef.current,
            accounts: accountsRef.current,
            activeId: activeSlot,
            authuser: authuserRef.current,
            ...(entitlementsRef?.current
              ? {
                  hasPlus: entitlementsRef.current.hasPlus,
                  hasVerifiedBadge: entitlementsRef.current.hasVerifiedBadge,
                }
              : {}),
          },
          {
            anchorEl: anchorEl || document.querySelector('.bs-dock-avatar'),
            nextUrl: window.location.href || mePathForAuthuser(authuserRef.current),
            accountHref: (acct: { authuser?: number }) =>
              mePathForAuthuser(acct.authuser ?? 0, window.location.hash || ''),
            onSwitchAccount: (target: { id?: string; authuser?: number; username?: string }) =>
              switchAccountInPlace(target, true),
            onSignOutAccount: (slotId?: string) => signOut({ slotId: slotId || activeSlot }),
            onSignOutAccounts: async (slotIds: string[]) => {
              clearCachedSyncToken();
              let removed = 0;
              let failed = 0;
              let lastOk: { signedOutAll?: boolean; authuser?: number } | null = null;
              for (const id of slotIds) {
                const out = await signOutAccount(id);
                if (out.ok) {
                  removed += 1;
                  lastOk = out;
                } else {
                  failed += 1;
                }
              }
              if (failed > 0) {
                toast(
                  removed > 0
                    ? `Signed out of ${removed} account(s), but ${failed} could not be signed out.`
                    : 'Could not sign out of the selected accounts.',
                  'error',
                );
                if (removed === 0) return;
              }
              if (lastOk?.signedOutAll) {
                window.location.href = '/signin?choose=1';
              } else {
                window.location.href = mePathForAuthuser(lastOk?.authuser ?? 0);
              }
            },
            onSignOutAll: () => signOut({ all: true }),
            onManageAccount: (acct?: { id?: string; authuser?: number; username?: string }) => {
              if (acct && (acct.id !== activeSlot || acct.authuser !== authuserRef.current)) {
                void switchAccountInPlace(acct, true).then(() => navigateSection('home', { shellTab: 'home' }));
                return;
              }
              navigateSection('home', { shellTab: 'home' });
            },
            onError: (msg: string) => toast(msg, 'error'),
          },
        );
      } catch {
        toast('Could not open account switcher.', 'error');
      }
    },
    [accountsRef, activeSlot, authuserRef, entitlementsRef, navigateSection, switchAccountInPlace, userRef],
  );

  return { switchAccountInPlace, openAccountSheet };
}
