import type { ReactNode } from 'react';
import { BANSIFY_CONFIG } from '../../lib/config.ts';
import type { SyncKeyStatus } from '../../lib/syncPinApi.ts';

const domain = BANSIFY_CONFIG.APP_DOMAIN;

export type ParentSectionId = 'home' | 'personal' | 'security' | 'data' | 'people' | 'apps';
export type ShellTabId =
  | 'home'
  | 'personal'
  | 'security'
  | 'activity'
  | 'data'
  | 'removed';

export interface ShellSectionDef {
  id: Exclude<ShellTabId, 'removed'>;
  parent: ParentSectionId;
  label: string;
  icon: string;
  sub: string;
}

export const PARENT_SECTION_LABELS: Record<ParentSectionId, string> = {
  home: 'Overview',
  personal: 'Profile',
  security: 'Security',
  data: 'Storage & Data',
  people: 'People & sharing',
  apps: 'Connected apps',
};

export const SHELL_SECTIONS: ShellSectionDef[] = [
  {
    id: 'home',
    parent: 'home',
    label: 'Overview',
    icon: 'home',
    sub: 'Account snapshot, quick actions and security checkup',
  },
  {
    id: 'personal',
    parent: 'personal',
    label: 'Profile',
    icon: 'person',
    sub: 'Photo, name, optional details, email and recovery contact',
  },
  {
    id: 'security',
    parent: 'security',
    label: 'Security',
    icon: 'shield_lock',
    sub: 'Password, Google sign-in, recovery and active devices',
  },
  {
    id: 'activity',
    parent: 'data',
    label: 'Activity',
    icon: 'history',
    sub: 'Recent sign-ins, security updates and account events',
  },
  {
    id: 'data',
    parent: 'data',
    label: 'Storage & Data',
    icon: 'cloud',
    sub: 'Shared storage quota, data export and account deletion',
  },
];

export interface DockAppItem {
  label: string;
  icon: string;
  url: string;
  logo: string;
  hasCustomSvg?: boolean;
}

export const DOCK_APPS: DockAppItem[] = [
  { label: 'Mail', icon: 'mail', url: `https://mail.${domain}`, logo: `https://mail.${domain}/icon-192.png` },
  { label: 'Drive', icon: 'storage', url: `https://drive.${domain}`, logo: `https://drive.${domain}/icon-192.png` },
  { label: 'Meet', icon: 'videocam', url: `https://meet.${domain}`, logo: `https://meet.${domain}/icon-192.png` },
  { label: 'Pay', icon: 'account_balance', url: `https://pay.${domain}`, logo: `https://pay.${domain}/icon-192.png` },
  { label: 'AI', icon: 'explore', url: `https://ai.${domain}`, logo: `https://ai.${domain}/icon-192.png` },
  { label: 'GitPlus', icon: 'language', url: `https://gitplus.${domain}`, logo: `https://gitplus.${domain}/icon-192.png`, hasCustomSvg: true },
];

export interface SocialLinkItem {
  label: string;
  bg: string;
  url: string;
  viewBox?: string;
  renderPath: () => ReactNode;
}

export const VALID_PARENT_SECTIONS: ParentSectionId[] = [
  'home',
  'personal',
  'security',
  'data',
  'people',
  'apps',
];

export function parseHashSection(hash: string): ParentSectionId {
  const raw = hash.replace(/^#/, '') as ParentSectionId;
  return VALID_PARENT_SECTIONS.includes(raw) ? raw : 'home';
}

export function defaultShellTabForParent(section: ParentSectionId): ShellTabId {
  if (section === 'home' || section === 'personal' || section === 'security' || section === 'data') {
    return section;
  }
  return 'removed';
}

export type DialogKind =
  | { type: 'name' }
  | { type: 'dob' }
  | { type: 'gender' }
  | { type: 'recovery' }
  | { type: 'photo' }
  | { type: 'password' }
  | { type: 'delete' }
  | { type: 'google-settings' }
  | { type: 'settings' }
  | { type: 'sync-pin-set' }
  | { type: 'sync-pin-change'; status?: SyncKeyStatus | null }
  | { type: 'sync-pin-reset' }
  | {
      type: 'session-signout';
      session?: { id?: string; device_name?: string | null; browser?: string | null } | null;
    }
  | {
      type: 'disconnect-app';
      app: { id: string; name?: string };
    };

export function findShellSection(id: string): ShellSectionDef {
  return SHELL_SECTIONS.find((s) => s.id === id) || SHELL_SECTIONS[0];
}
