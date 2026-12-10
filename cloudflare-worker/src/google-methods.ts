/** Single Google sign-in link helpers backed directly by users table columns. */
import type { D1Database, Env } from './types.ts';
import { sendSecurityEmail } from './security-email.ts';
import { logActivity } from './users.ts';

export const GOOGLE_METHOD_LIMIT = 1;

export async function googleMethods(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      `SELECT id, google_sub, google_email, updated_at, created_at
         FROM users WHERE id = ? LIMIT 1`,
    )
    .bind(userId)
    .first();
  if (!row?.google_sub) return [];
  return [
    {
      id: 'primary',
      email: String(row.google_email || ''),
      created_at: String(row.updated_at || row.created_at || ''),
    },
  ];
}

export async function notifyGoogleChange(
  db: D1Database,
  env: Env,
  userId: string,
  action: 'added' | 'removed',
  email: string,
  previousEmails: string[],
  request: Request,
): Promise<boolean> {
  let recovery: Record<string, any> | null = null;
  let metadataLoaded = false;
  try {
    recovery = await db
      .prepare(
        `SELECT username, CASE WHEN recovery_email_verified = 1 THEN recovery_email END AS email
           FROM profiles WHERE id = ?`,
      )
      .bind(userId)
      .first();
    metadataLoaded = true;
  } catch {
    /* A notification lookup cannot turn a committed mutation into an error. */
  }
  const recipients = new Set([
    ...previousEmails.filter(Boolean),
    ...(email ? [email] : []),
    ...(recovery?.email ? [String(recovery.email)] : []),
  ]);
  const address = recovery?.username ? `${recovery.username}@${env.APP_DOMAIN}` : 'your Bansify Account';
  const delivered = await Promise.all(
    [...recipients].map((to) =>
      sendSecurityEmail(
        env,
        to,
        `Google sign-in method ${action}`,
        `A Google sign-in method (${email}) was ${action} on ${address}.\n\n` +
          `If this was not you, open ${env.AUTH_HUB_URL} directly, review Security and sign out unknown devices. ` +
          'Never share passwords, verification codes or recovery codes.',
      ),
    ),
  );
  const sent = metadataLoaded && delivered.length > 0 && delivered.every(Boolean);
  await logActivity(
    db,
    userId,
    `google_method_${action}`,
    `Google sign-in method ${action}`,
    `${email}. ${sent ? 'Security email sent.' : 'Security email could not be delivered to every address.'}`,
    request,
  );
  return sent;
}
