/** Load only available backend metadata cleanly. */
import { api } from '../../js/api.js';
import { escapeHtml } from '../../js/common.js';
import { beginView } from './view-context.js';

export async function loadSecurityOverview(user) {
  const current = beginView('security-overview');
  const [google, provider] = await Promise.all([api.get('/auth/google/links'), api.get('/auth/google/status')]);
  if (!current()) return;
  const googleOwned = google.ok && google.data?.user_id === user?.id;
  const count = Array.isArray(google.data?.links) ? google.data.links.length : 0;
  const googleText = googleOwned
    ? (count > 0 ? `${count} connected` : 'Not connected') +
      (provider.ok && provider.data?.enabled === false ? ' · Unavailable on this site' : !provider.ok ? ' · Provider status unknown' : '')
    : 'Status unavailable · Open to retry';
  const node = document.getElementById('sec-google-count');
  if (node) node.textContent = googleText;
  const box = document.getElementById('security-readiness');
  if (!box) return;
  const recovery = user?.recovery_email_verified === true
    ? 'Current recovery address verified'
    : user?.recovery_email
      ? 'Current recovery address verification not confirmed'
      : 'No recovery email added';
  box.innerHTML = `<p>${escapeHtml(recovery)}. Review the recovery and sign-in methods you can actually access.</p>
    ${!googleOwned || !provider.ok ? '<p role="alert">Some security information could not be loaded.</p><button type="button" class="btn btn-tonal" id="btn-retry-security">Retry security summary</button>' : ''}`;
  document.getElementById('btn-retry-security')?.addEventListener('click', () => loadSecurityOverview(user));
}
