import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import type { UserProfile } from '../../lib/accounts.ts';
import { getTheme, setTheme } from '../../lib/theme.ts';
import type { ThemeMode } from '../../lib/theme.ts';
import { ModalFrame } from './ModalFrame.tsx';

interface SettingsDialogProps {
  user: UserProfile;
  onClose: () => void;
}

export function SettingsDialog({ user, onClose }: SettingsDialogProps) {
  const [theme, setThemeState] = useState<ThemeMode>(() => getTheme());

  useEffect(() => {
    const sync = () => setThemeState(getTheme());
    window.addEventListener('bansify-theme-change', sync);
    return () => window.removeEventListener('bansify-theme-change', sync);
  }, []);

  const chooseTheme = (next: ThemeMode) => {
    setTheme(next);
    setThemeState(next);
  };

  return (
    <ModalFrame
      title="Appearance"
      sub="Choose light or dark mode for your Bansify Account."
      user={user}
      cancelLabel={null}
      onClose={onClose}
      actions={
        <button type="button" className="btn btn-primary" id="settings-done-btn" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="bs-settings-body">
        <section className="bs-settings-group" aria-labelledby="settings-theme-heading">
          <div className="bs-settings-group-head">
            <span className="bs-settings-group-icon" aria-hidden="true">
              <Icon name="palette" />
            </span>
            <div>
              <h3 className="bs-settings-heading" id="settings-theme-heading">
                Theme
              </h3>
              <p className="bs-settings-desc">Switch appearance across your account dashboard.</p>
            </div>
          </div>

          <div className="bs-theme-choices" role="radiogroup" aria-label="Theme mode">
            <button
              type="button"
              role="radio"
              aria-checked={theme === 'light'}
              className={`bs-theme-choice${theme === 'light' ? ' is-selected' : ''}`}
              id="settings-theme-light"
              onClick={() => chooseTheme('light')}
            >
              <span className="bs-theme-choice-icon" aria-hidden="true">
                <Icon name="light_mode" />
              </span>
              <span className="bs-theme-choice-text">
                <strong>Light</strong>
                <span>Bright lavender surface</span>
              </span>
              {theme === 'light' && (
                <span className="bs-theme-check" aria-hidden="true">
                  <Icon name="check" />
                </span>
              )}
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={theme === 'dark'}
              className={`bs-theme-choice${theme === 'dark' ? ' is-selected' : ''}`}
              id="settings-theme-dark"
              onClick={() => chooseTheme('dark')}
            >
              <span className="bs-theme-choice-icon" aria-hidden="true">
                <Icon name="dark_mode" />
              </span>
              <span className="bs-theme-choice-text">
                <strong>Dark</strong>
                <span>Deep obsidian surface</span>
              </span>
              {theme === 'dark' && (
                <span className="bs-theme-check" aria-hidden="true">
                  <Icon name="check" />
                </span>
              )}
            </button>
          </div>
        </section>
      </div>
    </ModalFrame>
  );
}
