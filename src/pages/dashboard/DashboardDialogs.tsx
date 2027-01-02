import type { UserProfile } from '../../lib/accounts.ts';
import { PhotoEditorDialog } from './PhotoEditorDialog.tsx';
import { ProfileDialogs } from './ProfileDialogs.tsx';
import { SecurityDialogs } from './SecurityDialogs.tsx';
import { SettingsDialog } from './ShellChrome.tsx';
import type { DialogKind } from './shellConfig.ts';

interface DashboardDialogsProps {
  dialog: DialogKind | null;
  user: UserProfile;
  onClose: () => void;
  onUserUpdated: (updated: UserProfile) => void;
  onDataChanged: () => void;
}

const PROFILE_DIALOG_TYPES = ['name', 'dob', 'gender', 'recovery', 'disconnect-app'];
const SECURITY_DIALOG_TYPES = [
  'password',
  'delete',
  'session-signout',
  'google-settings',
  'sync-pin-set',
  'sync-pin-change',
  'sync-pin-reset',
];

export function DashboardDialogs({
  dialog,
  user,
  onClose,
  onUserUpdated,
  onDataChanged,
}: DashboardDialogsProps) {
  if (!dialog) return null;

  if (dialog.type === 'photo') {
    return (
      <PhotoEditorDialog
        user={user}
        onClose={onClose}
        onUserUpdated={onUserUpdated}
        onDataChanged={onDataChanged}
      />
    );
  }

  if (PROFILE_DIALOG_TYPES.includes(dialog.type)) {
    return (
      <ProfileDialogs
        dialog={dialog}
        user={user}
        onClose={onClose}
        onUserUpdated={onUserUpdated}
        onDataChanged={onDataChanged}
      />
    );
  }

  if (SECURITY_DIALOG_TYPES.includes(dialog.type)) {
    return (
      <SecurityDialogs
        dialog={dialog}
        user={user}
        onClose={onClose}
        onUserUpdated={onUserUpdated}
        onDataChanged={onDataChanged}
      />
    );
  }

  if (dialog.type === 'settings') {
    return <SettingsDialog user={user} onClose={onClose} />;
  }

  return null;
}
