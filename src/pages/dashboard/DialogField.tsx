import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { api } from '../../lib/api.ts';
import { parsePageAuthuser } from '../../lib/authuser.ts';
import { googleApi, verifyWithGoogle } from '../../lib/googleAuth.ts';
import { captureView } from '../../lib/viewContext.ts';

interface DialogFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  hint?: string;
  maxLength?: number;
  placeholder?: string;
  autoComplete?: string;
  eye?: boolean;
  disabled?: boolean;
  hasError?: boolean;
}

export function DialogField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  hint = '',
  maxLength,
  placeholder = ' ',
  autoComplete,
  eye = false,
  disabled = false,
  hasError = false,
}: DialogFieldProps) {
  const [revealed, setRevealed] = useState(false);
  const inputType = eye && revealed ? 'text' : type;

  return (
    <div className="auth-field-group">
      <div className={`btn-field-box${hasError ? ' box-error' : ''}`}>
        <input
          className="input"
          id={id}
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={`${id}-hint`}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <label className="floating" htmlFor={id}>
          {label}
        </label>
        {eye && (
          <button
            type="button"
            className="input-eye"
            data-eye={id}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            aria-pressed={revealed}
            onClick={() => setRevealed((prev) => !prev)}
          >
            <Icon name={revealed ? 'visibility_off' : 'visibility'} />
          </button>
        )}
      </div>
      <div className="auth-helper" id={`${id}-hint`}>
        {hint}
      </div>
    </div>
  );
}

export function CredentialField({
  user,
  id,
  value,
  onChange,
  disabled = false,
}: {
  user: UserProfile;
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  if (user.has_password === false) {
    return (
      <>
        <input id={id} type="hidden" value="" readOnly />
        <p>No password added. You will verify with Google to continue.</p>
      </>
    );
  }
  return (
    <DialogField
      id={id}
      label="Current password"
      type="password"
      autoComplete="current-password"
      eye
      value={value}
      onChange={onChange}
      disabled={disabled}
    />
  );
}

export async function securityPost<T = { user?: UserProfile; url?: string; notification_sent?: boolean }>(
  path: string,
  body: Record<string, unknown>,
  owner: UserProfile,
): Promise<{ ok: boolean; data?: T; error?: string; status?: number }> {
  const selector = parsePageAuthuser();
  const valid = captureView();
  const current = () => valid() && selector === parsePageAuthuser();

  if (owner.has_password === false) {
    const proof = await verifyWithGoogle(owner.id, { isCurrent: current });
    if (!proof.ok) return { ok: false, error: proof.error };
    if (!current()) {
      return { ok: false, error: 'The selected account changed. Please try again.' };
    }
    return googleApi<T>(path, body);
  }
  if (path.startsWith('/auth/google/')) {
    return googleApi<T>(path, body);
  }
  const res = await api.post<T>(path, body);
  return {
    ok: res.ok,
    data: res.data ?? undefined,
    error: res.error ?? undefined,
    status: res.status,
  };
}
