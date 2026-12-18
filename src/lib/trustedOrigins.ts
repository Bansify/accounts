/** Explicit browser redirect destinations; keep aligned with the Worker SSO policy. */
import { BANSIFY_CONFIG } from './config.ts';

const services = [
  '', 'accounts', 'api', 'mail', 'meet', 'drive', 'notes', 'calendar',
  'contacts', 'pay', 'ai', 'browser', 'store', 'storeconsole', 'storeadmin', 'storeapp',
];

export function trustedRedirectOrigin(url: URL): boolean {
  if (url.username || url.password) return false;
  if (typeof globalThis.location !== 'undefined' && url.origin === globalThis.location.origin) return true;
  if (url.protocol !== 'https:' || url.port) return false;
  const domain = BANSIFY_CONFIG.APP_DOMAIN;
  return (
    services.some((service) => url.origin === `https://${service ? service + '.' : ''}${domain}`) ||
    (BANSIFY_CONFIG.SSO_REDIRECT_ORIGINS || []).includes(url.origin)
  );
}
