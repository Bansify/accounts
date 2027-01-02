/**
 * =============================================================================
 * BANSIFY PLUS RING, VERIFIED BLUE TICK & ENTITLEMENTS HELPER (Shared Widget)
 * =============================================================================
 */

export const ENTITLEMENT_CACHE_TTL_MS = 60_000;
const ENTITLEMENT_TIMEOUT_MS = 5_000;
const entitlementCache = new Map();
const inflightEntitlements = new Map();

export const VERIFIED_TICK_SVG = `<svg class="gw-verified-tick" viewBox="0 0 24 24" width="16" height="16" shape-rendering="geometricPrecision" role="img" aria-label="Verified"><title>Verified Bansify account</title><path fill="#1d9bf0" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34Z"/><path fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M8.25 12.25 10.75 14.75 16 9.25"/></svg>`;

export const ACCOUNT_MENU_PLUS_CSS = `
.gw-avatar-ring-wrap {
  position: relative;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  padding: 3px;
  line-height: 0;
  flex-shrink: 0;
  isolation: isolate;
}
.gw-avatar-ring-wrap::before {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(124, 120, 255, 0.34) 48%, transparent 72%);
  pointer-events: none;
  z-index: 0;
}
.gw-plus-ring {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: conic-gradient(
    from 0deg,
    #4b46c8,
    #7c78ff,
    #38bdf8,
    #34d399,
    #ffb885,
    #f472b6,
    #7c78ff,
    #4b46c8
  );
  animation: gwPlusRingSpin 5s linear infinite;
  pointer-events: none;
  z-index: 1;
}
.gw-avatar-ring-inner {
  position: relative;
  z-index: 2;
  display: inline-grid;
  place-items: center;
  border-radius: 999px;
  overflow: hidden;
  line-height: 0;
  background: var(--gw-card, var(--gw-surface, #f7f5fa));
  box-shadow: 0 0 0 2px var(--gw-card, var(--gw-surface, #f7f5fa));
}
.gw-avatar-ring-inner .gw-avatar,
.gw-avatar-ring-inner .gw-avatar img {
  border-radius: 999px;
  -webkit-mask: none;
  mask: none;
}
.gw-trigger.has-plus-ring {
  border: 0;
  padding: 3px;
  width: calc(var(--gw-avatar-size, 36px) + 6px);
  height: calc(var(--gw-avatar-size, 36px) + 6px);
  overflow: visible;
}
.gw-trigger.has-plus-ring .gw-avatar {
  position: relative;
  z-index: 2;
  border-radius: 999px;
  overflow: hidden;
  box-shadow: 0 0 0 2px var(--gw-surface, #f7f5fa);
}
.gw-acct-name-row {
  display: flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-width: 0;
}
.gw-verified-tick {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  display: inline-block;
  vertical-align: middle;
}
@keyframes gwPlusRingSpin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .gw-plus-ring { animation: none; }
}
`;

export function parseEntitlementsPayload(body) {
  const ent = body && typeof body === 'object' && body.entitlements && typeof body.entitlements === 'object'
    ? body.entitlements
    : {};
  const hasVerifiedBadge = Boolean(ent['accounts.verified_badge']);
  const hasPlus = Boolean(ent['bansify.plus']) || hasVerifiedBadge;
  const extraRaw = Number(ent['drive.storage.extra_gb'] ?? 0);
  return {
    hasPlus,
    hasVerifiedBadge,
    extraDriveGb: Number.isFinite(extraRaw) && extraRaw > 0 ? extraRaw : 0,
  };
}

export function resolvePayOrigin(opts = {}, appDomain = 'bansify.com') {
  if (typeof opts.payOrigin === 'string' && opts.payOrigin.trim()) {
    return opts.payOrigin.trim().replace(/\/+$/, '');
  }
  const host = String(globalThis.location?.hostname || '').toLowerCase();
  const domain = String(appDomain || '').toLowerCase();
  if (!domain) return '';
  if (host === domain || host.endsWith(`.${domain}`)) {
    return `https://pay.${domain}`;
  }
  return '';
}

export function clearMenuEntitlementsCache() {
  entitlementCache.clear();
  inflightEntitlements.clear();
}

export async function fetchMenuEntitlements(opts = {}, appDomain = 'bansify.com', authuser = 0) {
  const empty = { hasPlus: false, hasVerifiedBadge: false, extraDriveGb: 0 };
  const payOrigin = resolvePayOrigin(opts, appDomain);
  if (!payOrigin || typeof globalThis.fetch !== 'function') return empty;

  const slot = Number.isInteger(authuser) && authuser >= 0 ? authuser : 0;
  const cacheKey = `${payOrigin}:${slot}`;
  const cached = entitlementCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ENTITLEMENT_CACHE_TTL_MS) {
    return cached.value;
  }
  const existing = inflightEntitlements.get(cacheKey);
  if (existing) return existing;

  const run = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? globalThis.setTimeout(() => controller.abort(), ENTITLEMENT_TIMEOUT_MS) : null;
    try {
      const res = await globalThis.fetch(`${payOrigin}/api/v1/me/entitlements`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Bansify-Authuser': String(slot),
        },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (!res.ok) return empty;
      const body = await res.json().catch(() => null);
      const parsed = parseEntitlementsPayload(body);
      entitlementCache.set(cacheKey, { at: Date.now(), value: parsed });
      return parsed;
    } catch {
      return empty;
    } finally {
      if (timer !== null) globalThis.clearTimeout(timer);
    }
  })();

  inflightEntitlements.set(cacheKey, run);
  try {
    return await run;
  } finally {
    inflightEntitlements.delete(cacheKey);
  }
}
