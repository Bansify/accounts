import type { ReactNode } from 'react';
import { BANSIFY_CONFIG } from '../../lib/config.ts';

const domain = BANSIFY_CONFIG.APP_DOMAIN;

export type ParentSectionId = 'home' | 'personal' | 'security' | 'data' | 'people' | 'apps';
export type ShellTabId =
  | 'home'
  | 'personal'
  | 'contact'
  | 'security'
  | 'devices'
  | 'activity'
  | 'storage'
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
  home: 'Home',
  personal: 'Personal info',
  security: 'Security',
  data: 'Data & privacy',
  people: 'People & sharing',
  apps: 'Connected apps',
};

export const SHELL_SECTIONS: ShellSectionDef[] = [
  {
    id: 'home',
    parent: 'home',
    label: 'Home',
    icon: 'home',
    sub: 'Account overview, security checkup and quick shortcuts',
  },
  {
    id: 'personal',
    parent: 'personal',
    label: 'Profile & photo',
    icon: 'person',
    sub: 'Your profile photo, display name, birthday and gender',
  },
  {
    id: 'contact',
    parent: 'personal',
    label: 'Contact info',
    icon: 'alternate_email',
    sub: 'Account email address, phone number and recovery email',
  },
  {
    id: 'security',
    parent: 'security',
    label: 'Sign-in & security',
    icon: 'shield_lock',
    sub: 'Password, Google sign-in and recovery',
  },
  {
    id: 'devices',
    parent: 'security',
    label: 'Your devices',
    icon: 'devices',
    sub: 'Active browser and device sessions signed in to this account',
  },
  {
    id: 'activity',
    parent: 'data',
    label: 'Activity log',
    icon: 'history',
    sub: 'Recent sign-ins, security updates and account events',
  },
  {
    id: 'storage',
    parent: 'data',
    label: 'Storage',
    icon: 'cloud',
    sub: 'Shared storage usage across Bansify Drive and Mail',
  },
  {
    id: 'data',
    parent: 'data',
    label: 'Data & privacy',
    icon: 'database',
    sub: 'Export your account data or permanently delete your account',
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
  { label: 'Drive', icon: 'hard_drive', url: `https://drive.${domain}`, logo: `https://drive.${domain}/icon-192.png` },
  { label: 'Meet', icon: 'videocam', url: `https://meet.${domain}`, logo: `https://meet.${domain}/icon-192.png` },
  { label: 'Pay', icon: 'payments', url: `https://pay.${domain}`, logo: `https://pay.${domain}/icon-192.png` },
  { label: 'AI', icon: 'auto_awesome', url: `https://ai.${domain}`, logo: `https://ai.${domain}/icon-192.png` },
  { label: 'GitPlus', icon: 'code', url: `https://gitplus.${domain}`, logo: `https://gitplus.${domain}/icon-192.png`, hasCustomSvg: true },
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
  | { type: 'phone' }
  | { type: 'recovery' }
  | { type: 'photo' }
  | { type: 'password' }
  | { type: 'delete' }
  | { type: 'google-settings' }
  | { type: 'settings' }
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
