import { BANSIFY_CONFIG } from './config.ts';

const domain = BANSIFY_CONFIG.APP_DOMAIN;

export interface BansifyAppEntry {
  id: string;
  name: string;
  url: string;
  icon: string;
  description: string;
}

/**
 * Bansify product catalog (Accounts dashboard).
 * Core = First-party Bansify Services: automatically enabled with the account, non-revocable.
 * Others = Connected apps using Sign in with Bansify: revocable at any time.
 */
export const BANSIFY_SERVICES: BansifyAppEntry[] = [
  {
    id: 'gothwad-meet',
    name: 'Bansify Meet',
    url: `https://meet.${domain}`,
    icon: 'video',
    description: 'Video meetings for your Bansify Account',
  },
  {
    id: 'gothwad-mail',
    name: 'Bansify Mail',
    url: `https://mail.${domain}`,
    icon: 'mail',
    description: `Your account address at ${domain}; mailbox availability is managed by Mail`,
  },
  {
    id: 'bansify-store',
    name: 'Bansify Store',
    url: `https://store.${domain}`,
    icon: 'store',
    description: 'Apps and add-ons for Bansify Store',
  },
  {
    id: 'gothwad-drive',
    name: 'Bansify Drive',
    url: `https://drive.${domain}`,
    icon: 'hard-drive',
    description: 'Files and folders on your account',
  },
  {
    id: 'gothwad-notes',
    name: 'Bansify Notes',
    url: `https://notes.${domain}`,
    icon: 'file-text',
    description: 'Notes and lists, synced',
  },
  {
    id: 'gothwad-calendar',
    name: 'Bansify Calendar',
    url: `https://calendar.${domain}`,
    icon: 'calendar',
    description: 'Events and reminders',
  },
  {
    id: 'gothwad-contacts',
    name: 'Bansify Contacts',
    url: `https://contacts.${domain}`,
    icon: 'users',
    description: 'People and addresses',
  },
];

export const BANSIFY_PRODUCTS: BansifyAppEntry[] = [
  {
    id: 'gothwad-tube',
    name: 'Bansify Tube (PlusTube)',
    url: `https://tube.${domain}`,
    icon: 'play',
    description: 'Video - PlusTube',
  },
  {
    id: 'gothwad-chat',
    name: 'GrixChat (Bansify Chat)',
    url: `https://grixchat.${domain}`,
    icon: 'message-circle',
    description: 'Messaging',
  },
  {
    id: 'gothwad-indogram',
    name: 'Indogram',
    url: `https://indogram.${domain}`,
    icon: 'send',
    description: 'Telegram-style chat',
  },
];

export const GOTHWAD_SERVICES = BANSIFY_SERVICES;
export const GOTHWAD_PRODUCTS = BANSIFY_PRODUCTS;
export const CORE_APP_IDS = BANSIFY_SERVICES.map((a) => a.id);

export function isCoreApp(id: string): boolean {
  return CORE_APP_IDS.includes(id);
}
