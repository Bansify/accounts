import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { api } from '../../lib/api.ts';
import { birthDateError } from '../../lib/birthDate.ts';
import { toast } from '../../lib/common.ts';
import { captureView } from '../../lib/viewContext.ts';
import { DialogField } from './DialogField.tsx';
import { ModalFrame } from './ModalFrame.tsx';
import { DisconnectAppDialog, PhoneDialog, RecoveryDialog } from './ProfileSecurityDialogs.tsx';
import type { DialogKind } from './shellConfig.ts';

interface ProfileDialogsProps {
  dialog: DialogKind;
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onDataChanged: () => void;
}

export function ProfileDialogs({
  dialog,
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: ProfileDialogsProps) {
  switch (dialog.type) {
    case 'name':
      return <NameDialog user={user} onClose={onClose} onUserUpdated={onUserUpdated} onDataChanged={onDataChanged} />;
    case 'dob':
      return <DobDialog user={user} onClose={onClose} onUserUpdated={onUserUpdated} onDataChanged={onDataChanged} />;
    case 'gender':
      return <GenderDialog user={user} onClose={onClose} onUserUpdated={onUserUpdated} onDataChanged={onDataChanged} />;
    case 'phone':
      return <PhoneDialog user={user} onClose={onClose} onUserUpdated={onUserUpdated} onDataChanged={onDataChanged} />;
    case 'recovery':
      return <RecoveryDialog user={user} onClose={onClose} onUserUpdated={onUserUpdated} onDataChanged={onDataChanged} />;
    case 'disconnect-app':
      return (
        <DisconnectAppDialog
          app={dialog.app}
          user={user}
          onClose={onClose}
          onDataChanged={onDataChanged}
        />
      );
    default:
      return null;
  }
}

function NameDialog({
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: Omit<ProfileDialogsProps, 'dialog'>) {
  const [firstName, setFirstName] = useState(user.first_name || '');
  const [lastName, setLastName] = useState(user.last_name || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const unchanged =
    firstName.trim() === (user.first_name || '').trim() &&
    lastName.trim() === (user.last_name || '').trim();

  async function save() {
    if (busy || unchanged) return;
    const f = firstName.trim();
    const l = lastName.trim();
    if (!f || !l) {
      setError('Enter both first and last name.');
      document.getElementById(!f ? 'dlg-first-name' : 'dlg-last-name')?.focus();
      return;
    }
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await api.post<{ user?: UserProfile }>('/auth/update-profile', {
        first_name: f,
        last_name: l,
      });
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      if (res.data?.user) onUserUpdated(res.data.user);
      onDataChanged();
      onClose();
      toast('Name updated');
    } catch {
      if (valid()) setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Name"
      sub="Changes to your name will be reflected across your emails and Bansify services."
      user={user}
      busy={busy}
      isDirty={!unchanged}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="dlg-save"
          disabled={busy || unchanged}
          onClick={save}
        >
          {busy ? 'Saving...' : 'Save'}
        </button>
      }
    >
      <DialogField
        id="dlg-first-name"
        label="First name"
        value={firstName}
        onChange={setFirstName}
        disabled={busy}
      />
      <DialogField
        id="dlg-last-name"
        label="Last name"
        value={lastName}
        onChange={setLastName}
        disabled={busy}
      />
    </ModalFrame>
  );
}

function DobDialog({
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: Omit<ProfileDialogsProps, 'dialog'>) {
  const [initYear = '', initMonth = '', initDay = ''] = (user.date_of_birth || '').split('-');
  const [day, setDay] = useState(initDay);
  const [month, setMonth] = useState(initMonth);
  const [year, setYear] = useState(initYear);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function computeValue(): string {
    const d = day.trim();
    const m = month.trim();
    const y = year.trim();
    if (!d && !m && !y) return '';
    if (/^\d{1,2}$/.test(d) && /^\d{1,2}$/.test(m) && /^\d{4}$/.test(y)) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return 'incomplete';
  }

  const currentVal = computeValue();
  const initialVal = user.date_of_birth || '';
  const unchanged = currentVal === initialVal;

  async function save() {
    if (busy || unchanged) return;
    const msg = birthDateError(currentVal);
    if (msg) {
      setError(msg);
      document.getElementById('dlg-dob-day')?.focus();
      return;
    }
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await api.post<{ user?: UserProfile }>('/auth/update-profile', {
        date_of_birth: currentVal,
      });
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      if (res.data?.user) onUserUpdated(res.data.user);
      onDataChanged();
      onClose();
      toast(currentVal ? 'Date of birth updated' : 'Date of birth removed');
    } catch {
      if (valid()) setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Date of birth"
      sub="Optional profile detail. Leave all three parts blank to remove it. Saving does not change sharing permissions."
      user={user}
      busy={busy}
      isDirty={day !== initDay || month !== initMonth || year !== initYear}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="dlg-save"
          disabled={busy || unchanged}
          onClick={save}
        >
          {busy ? 'Saving...' : 'Save'}
        </button>
      }
    >
      <div
        className="btn-field-box profile-birthday"
        role="group"
        aria-label="Date of birth, day month year"
      >
        <input
          className="input"
          id="dlg-dob-day"
          inputMode="numeric"
          maxLength={2}
          placeholder="Day"
          aria-label="Day"
          autoComplete="bday-day"
          disabled={busy}
          value={day}
          onChange={(e) => setDay(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
        />
        <input
          className="input"
          id="dlg-dob-month"
          inputMode="numeric"
          maxLength={2}
          placeholder="Month"
          aria-label="Month"
          autoComplete="bday-month"
          disabled={busy}
          value={month}
          onChange={(e) => setMonth(e.target.value.replace(/[^0-9]/g, '').slice(0, 2))}
        />
        <input
          className="input"
          id="dlg-dob-year"
          inputMode="numeric"
          maxLength={4}
          placeholder="Year"
          aria-label="Year"
          autoComplete="bday-year"
          disabled={busy}
          value={year}
          onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
        />
      </div>
      <p className="profile-birthday-note">Day / Month / Year. Use a valid date in the past.</p>
    </ModalFrame>
  );
}

function GenderDialog({
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: Omit<ProfileDialogsProps, 'dialog'>) {
  const [gender, setGender] = useState(user.gender || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const unchanged = gender === (user.gender || '');

  async function save() {
    if (busy || unchanged) return;
    const valid = captureView();
    setBusy(true);
    setError('');
    try {
      const res = await api.post<{ user?: UserProfile }>('/auth/update-profile', { gender });
      if (!valid()) return;
      if (!res.ok) {
        setError(res.error || 'Could not save. Please try again.');
        return;
      }
      if (res.data?.user) onUserUpdated(res.data.user);
      onDataChanged();
      onClose();
      toast(gender ? 'Gender updated' : 'Gender removed');
    } catch {
      if (valid()) setError('Could not reach Accounts. Your changes have not been confirmed. Try again.');
    } finally {
      if (valid()) setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Gender"
      sub="Optional profile detail. Choose Not set to remove it. Saving does not change sharing permissions."
      user={user}
      busy={busy}
      isDirty={!unchanged}
      error={error}
      onClose={onClose}
      actions={
        <button
          type="button"
          className="btn btn-primary"
          id="dlg-save"
          disabled={busy || unchanged}
          onClick={save}
        >
          {busy ? 'Saving...' : 'Save'}
        </button>
      }
    >
      <div className="auth-field-group">
        <div className="btn-field-box">
          <select
            className="input"
            id="dlg-gender"
            style={{ padding: '20px 16px 8px' }}
            value={gender}
            disabled={busy}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">Not set</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
            <option value="Rather not say">Rather not say</option>
          </select>
          <label className="floating" htmlFor="dlg-gender">
            Gender
          </label>
          <span
            style={{
              position: 'absolute',
              right: 14,
              top: '50%',
              transform: 'translateY(-50%)',
              pointerEvents: 'none',
              color: 'var(--text-muted)',
              display: 'inline-flex',
            }}
          >
            <Icon name="expand_more" />
          </span>
        </div>
      </div>
    </ModalFrame>
  );
}
