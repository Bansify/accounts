/** Security email transport. Missing configuration or delivery errors fail explicitly. */
import type { Env } from './types.ts';

export async function sendSecurityEmail(env: Env, to: string, subject: string, text: string): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) return false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.RESEND_API_KEY}` },
      body: JSON.stringify({ from: env.RESEND_FROM, to: [to], subject, text }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error('security_email_failed', {
        status: response.status,
        from: env.RESEND_FROM,
        subject,
        detail: detail.slice(0, 400),
      });
      return false;
    }
    return true;
  } catch (err) {
    console.error('security_email_error', { from: env.RESEND_FROM, subject, error: String(err) });
    return false;
  }
}
