/**
 * =============================================================================
 * UNIVERSAL ACCOUNT WIDGET - SIGN-OUT SELECTION & API HELPERS
 * =============================================================================
 */

import {
  CHECK_SVG,
  normalizeMenuAccount,
  resolveEndpoints,
  signOutConfirmLabel,
} from './account-menu-template.js';

export function syncSignOutSelectionUI(layerEl, list, selectedIds, busy = false) {
  if (!layerEl?.querySelectorAll) return;
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  const validCount = list.filter((a) => selected.has(a.id)).length;
  const allSelected = list.length > 0 && validCount === list.length;

  layerEl.querySelectorAll('[data-gw-signout-pick]').forEach((inp) => {
    const id = inp.getAttribute('data-gw-signout-pick');
    const checked = Boolean(id && selected.has(id));
    inp.checked = checked;
    const row = inp.closest?.('.gw-select-row');
    row?.classList?.toggle('is-selected', checked);
    const box = row?.querySelector?.('.gw-select-check');
    if (box) box.innerHTML = checked ? CHECK_SVG : '';
  });

  const toggleBtn = layerEl.querySelector('[data-gw-action="signout-toggle-all"]');
  if (toggleBtn) toggleBtn.textContent = allSelected ? 'Clear selection' : 'Select all';

  const confirmBtn = layerEl.querySelector('[data-gw-action="signout-confirm"]');
  if (confirmBtn) {
    confirmBtn.disabled = validCount === 0 || busy;
    const span = confirmBtn.querySelector?.('span');
    if (span) span.textContent = signOutConfirmLabel(validCount, list.length);
  }
}

export async function executeSelectedSignOut({
  chosen,
  totalCount,
  accounts,
  opts,
  callApi,
  onClose,
  onBusyChange,
  onClearError,
  onShowError,
  onPartialFailure,
}) {
  if (chosen.length === 0) return;
  const allChosen = chosen.length === totalCount;

  if (allChosen && typeof opts.onSignOutAll === 'function') {
    onClose();
    await opts.onSignOutAll();
    return;
  }
  if (chosen.length === 1 && typeof opts.onSignOutAccount === 'function') {
    onClose();
    await opts.onSignOutAccount(chosen[0].id, chosen[0]);
    return;
  }
  if (!allChosen && chosen.length > 1 && typeof opts.onSignOutAccounts === 'function') {
    onClose();
    await opts.onSignOutAccounts(chosen.map((a) => a.id), chosen);
    return;
  }

  onBusyChange(true);
  onClearError();

  try {
    if (allChosen) {
      const res = await callApi(opts, '/auth/signout', 'POST', {});
      if (!res.ok) {
        onBusyChange(false);
        onShowError(res.data?.error || res.data?.message || 'Could not sign out. Please try again.');
        return;
      }
      onClose();
      globalThis.location?.reload?.();
      return;
    }

    const removedIds = new Set();
    const failed = [];
    const { appDomain } = resolveEndpoints(opts);
    for (const target of chosen) {
      const res = await callApi(opts, `/auth/accounts/${encodeURIComponent(target.id)}/signout`, 'POST', {});
      if (res.ok) removedIds.add(target.id);
      else failed.push(target);
    }

    if (failed.length > 0) {
      onBusyChange(false);
      const remaining = removedIds.size > 0 && Array.isArray(accounts)
        ? accounts.filter((a, i) => !removedIds.has(normalizeMenuAccount(a, i, appDomain).id))
        : null;
      onPartialFailure(remaining, failed.map((a) => a.id));
      onShowError(
        removedIds.size > 0
          ? `Signed out of ${removedIds.size} account(s), but ${failed.length} could not be signed out. Please retry.`
          : 'Could not sign out of the selected accounts. Please try again.',
      );
      return;
    }

    onClose();
    globalThis.location?.reload?.();
  } catch {
    onBusyChange(false);
    onShowError('Network error while signing out. Please try again.');
  }
}
