/**
 * Native Android App Link fallback bridge for `/oauth/callback`.
 * When Chrome Custom Tabs performs a same-host navigation to `https://<host>/oauth/callback`,
 * this bridge hands the exact HTTPS callback URI to `com.bansify.accounts` (`AccountCallbackActivity`).
 */
export function buildAndroidCallbackIntentUrl(
  host = typeof location !== 'undefined' ? location.host : '',
  search = typeof location !== 'undefined' ? location.search || '' : '',
): string {
  return (
    `intent://${host}/oauth/callback${search}` +
    '#Intent;scheme=https;package=com.bansify.accounts;' +
    'action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end'
  );
}
