/**
 * =============================================================================
 * THEME - Google-style light/dark appearance toggle
 * =============================================================================
 * Defaults to DARK/LIGHT stored in `localStorage`.
 * `index.html` runs `/js/theme-init.js` before paint to prevent FOUC.
 */

const THEME_KEY = 'bansify-theme';
const THEME_BAR_COLOR: Record<'light' | 'dark', string> = { light: '#f7f5fa', dark: '#121118' };

export type ThemeMode = 'light' | 'dark';

export function getTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export function syncThemeColor(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', THEME_BAR_COLOR[theme] || THEME_BAR_COLOR.light);
}

export function setTheme(theme: ThemeMode): ThemeMode {
  const t: ThemeMode = theme === 'dark' ? 'dark' : 'light';
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', t);
    syncThemeColor(t);
    window.dispatchEvent(new CustomEvent('bansify-theme-change', { detail: t }));
  }
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch { /* storage unavailable in restricted private browsing */ }
  return t;
}

export function toggleTheme(): ThemeMode {
  return setTheme(getTheme() === 'dark' ? 'light' : 'dark');
}
