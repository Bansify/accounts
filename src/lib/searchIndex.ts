/** Search describes only available settings, with explicit destinations and common synonyms. */
export interface SettingSearchItem {
  title: string;
  sub: string;
  keywords: string;
  icon: string;
  section: string;
  shellTab: string;
  dialog?: string;
  target?: string;
  action?: string;
}

export const SETTINGS_INDEX: SettingSearchItem[] = [
  { title: 'Google sign-in', sub: 'Security · Connected Google account', keywords: 'gmail connect linked google login', icon: 'account_circle', section: 'security', shellTab: 'security', target: 'btn-google-settings', action: 'google' },
  { title: 'Change your name', sub: 'Profile · Account details', keywords: 'first last surname display name', icon: 'person', section: 'personal', shellTab: 'personal', dialog: 'name' },
  { title: 'Change your photo', sub: 'Profile · Account details', keywords: 'avatar picture image crop profile', icon: 'photo_camera', section: 'personal', shellTab: 'personal', dialog: 'photo' },
  { title: 'Date of birth', sub: 'Profile · Optional details', keywords: 'birthday dob age birth date', icon: 'cake', section: 'personal', shellTab: 'personal', dialog: 'dob' },
  { title: 'Gender', sub: 'Profile · Optional details', keywords: 'optional male female', icon: 'diversity_3', section: 'personal', shellTab: 'personal', dialog: 'gender' },
  { title: 'Recovery email', sub: 'Profile · Contact info', keywords: 'backup email address verify recovery', icon: 'mark_email_read', section: 'personal', shellTab: 'personal', dialog: 'recovery' },
  { title: 'Account email address', sub: 'Profile · Fixed identifier', keywords: 'bansify gothwad email username mailbox address', icon: 'alternate_email', section: 'personal', shellTab: 'personal', target: 'pi-email' },
  { title: 'Add or change password', sub: 'Security · Sign-in methods', keywords: 'password reset update login', icon: 'password', section: 'security', shellTab: 'security', dialog: 'password' },
  { title: 'Encryption Sync PIN', sub: 'Security · Browser sync vault', keywords: 'sync pin browser encryption passwords autofill vault', icon: 'lock', section: 'security', shellTab: 'security', target: 'sync-pin-card' },
  { title: 'Recent security activity', sub: 'Activity · Sign-in history', keywords: 'login history events activity', icon: 'history', section: 'data', shellTab: 'activity', target: 'dp-activity' },
  { title: 'Your devices', sub: 'Security · Active sessions', keywords: 'sessions browsers computers phones device', icon: 'devices', section: 'security', shellTab: 'security', target: 'device-list' },
  { title: 'Sign out other devices', sub: 'Security · Active sessions', keywords: 'logout revoke sessions other devices', icon: 'logout', section: 'security', shellTab: 'security', target: 'btn-revoke-others' },
  { title: 'Storage', sub: 'Storage & Data · Shared quota', keywords: 'space quota drive mail usage', icon: 'cloud', section: 'data', shellTab: 'data', target: 'dp-storage-card' },
  { title: 'Export your data', sub: 'Storage & Data · Account data', keywords: 'download export backup account data', icon: 'download', section: 'data', shellTab: 'data', target: 'btn-export' },
  { title: 'Delete your account', sub: 'Storage & Data · Account data', keywords: 'remove close erase delete account', icon: 'warning', section: 'data', shellTab: 'data', dialog: 'delete' },
  { title: 'Profile visibility', sub: 'Profile · Sharing information', keywords: 'public private privacy sharing visibility', icon: 'person', section: 'personal', shellTab: 'personal', target: 'profile-visibility' },
  { title: 'Theme & appearance', sub: 'Appearance · Light or dark mode', keywords: 'theme dark light mode appearance settings color', icon: 'palette', section: 'home', shellTab: 'home', dialog: 'settings' },
  { title: 'Overview', sub: 'Account overview', keywords: 'dashboard overview home', icon: 'home', section: 'home', shellTab: 'home' },
];

const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function findSettings(query: string): SettingSearchItem[] {
  const q = normalize(query);
  if (!q) return [];
  return SETTINGS_INDEX.filter((item) => {
    const text = normalize(`${item.title} ${item.sub} ${item.keywords}`);
    return q.split(/\s+/).every((token) => text.includes(token));
  })
    .sort((a, b) => Number(normalize(b.title).startsWith(q)) - Number(normalize(a.title).startsWith(q)))
    .slice(0, 8);
}
