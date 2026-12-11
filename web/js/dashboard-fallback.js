window.__bansifyModuleError = function () {
  var box = document.getElementById('auth-loading');
  if (!box || !document.getElementById('dash-root').classList.contains('hidden')) return;
  box.innerHTML =
    '<p style="font-weight:500;color:var(--text);">Could not finish loading your Bansify Account.</p>' +
    '<div style="display:flex;gap:10px;margin-top:8px;">' +
    '<button type="button" class="btn btn-tonal" id="bansify-reload">Reload</button>' +
    '<a class="btn btn-primary" href="/signin?next=%2Fme">Sign in</a></div>';
  document.getElementById('bansify-reload').addEventListener('click', () => location.reload());
};
setTimeout(function () {
  if (!window.__BANSIFY_ME_BOOTED) window.__bansifyModuleError();
}, 8000);
// Capture module load errors without CSP-blocked HTML event attributes.
document.addEventListener('error', (event) => {
  if (event.target?.id === 'bansify-dashboard-module') window.__bansifyModuleError();
}, true);
