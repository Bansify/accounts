/** Google uses Accounts' same-origin API and HttpOnly proofs, never browser tokens. */
import { buildAuthHeaders } from './api.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function googleApi<T = any>(
  path: string,
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const response = await fetch(path.startsWith('/') ? `/api${path}` : `/api/auth/google/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = (await response.json()) as T & { message?: string; error?: string };
    return { ok: response.ok, data, error: data.message || data.error };
  } catch {
    return { ok: false, error: 'Could not reach Accounts. Please try again.' };
  }
}

export async function startGoogle(body: Record<string, unknown> = {}) {
  const result = await googleApi<{ url: string }>('start', body);
  if (result.ok && result.data?.url) location.assign(result.data.url);
  return result;
}

let verificationInFlight = false;

export async function verifyWithGoogle(
  expectedUserId: string,
  options: { isCurrent?: () => boolean } = {},
): Promise<{ ok: boolean; error?: string }> {
  if (verificationInFlight) {
    return { ok: false, error: 'Finish the current Google verification before starting another.' };
  }
  verificationInFlight = true;
  try {
    return await runGoogleVerification(expectedUserId, options);
  } finally {
    verificationInFlight = false;
  }
}

/** Fresh verification in a popup preserves unsaved settings and enrollment state. */
async function runGoogleVerification(
  expectedUserId: string,
  { isCurrent = () => true }: { isCurrent?: () => boolean },
): Promise<{ ok: boolean; error?: string }> {
  const popup = window.open('about:blank', 'bansify-google-verification', 'popup,width=520,height=700');
  if (!popup) return { ok: false, error: 'Allow popups to verify with Google, then try again.' };
  popup.opener = null;
  const started = await googleApi<{ url: string }>('start', { purpose: 'reauth', expected_user_id: expectedUserId });
  if (!started.ok || !started.data?.url) {
    popup.close();
    return { ok: false, error: started.error || 'Could not start Google verification.' };
  }
  if (!isCurrent()) {
    popup.close();
    return { ok: false, error: 'The account or settings screen changed. Start verification again.' };
  }
  popup.location.replace(started.data.url);
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    if (!isCurrent()) {
      popup.close();
      return { ok: false, error: 'Verification cancelled because the account changed.' };
    }
    const status = await googleApi<{ ready?: boolean; failed?: boolean }>('status?reauth=1');
    if (status.ok && status.data?.ready) {
      popup.close();
      return { ok: true };
    }
    if (popup.closed) return { ok: false, error: 'Google verification was cancelled. Your settings have not changed.' };
    if (status.data?.failed) {
      popup.close();
      return { ok: false, error: 'Google verification failed. Please try again.' };
    }
  }
  popup.close();
  return { ok: false, error: 'Google verification expired. Try again.' };
}
