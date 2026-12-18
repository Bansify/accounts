import type { RefObject } from 'react';
import { GoogleButton } from '../../components/GoogleButton.tsx';
import { readBirthDateParts } from '../../lib/birthDate.ts';
import { BANSIFY_CONFIG } from '../../lib/config.ts';

interface SignupStepsProps {
  step: 0 | 1 | 2;
  busy: boolean;
  optionalOpen: boolean;
  onToggleOptional: () => void;
  firstName: string;
  onFirstNameChange: (v: string) => void;
  lastName: string;
  onLastNameChange: (v: string) => void;
  birthDay: string;
  onBirthDayChange: (v: string) => void;
  birthMonth: string;
  onBirthMonthChange: (v: string) => void;
  birthYear: string;
  onBirthYearChange: (v: string) => void;
  username: string;
  onUsernameChange: (v: string) => void;
  usernameHint: { text: string; status: '' | 'ok' | 'bad' };
  password: string;
  onPasswordChange: (v: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
  recoveryEmail: string;
  onRecoveryEmailChange: (v: string) => void;
  phoneNumber: string;
  onPhoneNumberChange: (v: string) => void;
  onRequestNext: () => void;
  onGoToStep: (next: 0 | 1 | 2) => void;
  refs: {
    firstRef: RefObject<HTMLInputElement | null>;
    lastRef: RefObject<HTMLInputElement | null>;
    birthDayRef: RefObject<HTMLInputElement | null>;
    birthMonthRef: RefObject<HTMLInputElement | null>;
    birthYearRef: RefObject<HTMLInputElement | null>;
    usernameRef: RefObject<HTMLInputElement | null>;
    passwordRef: RefObject<HTMLInputElement | null>;
    recoveryRef: RefObject<HTMLInputElement | null>;
  };
}

export function SignupSteps({
  step,
  busy,
  optionalOpen,
  onToggleOptional,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  birthDay,
  onBirthDayChange,
  birthMonth,
  onBirthMonthChange,
  birthYear,
  onBirthYearChange,
  username,
  onUsernameChange,
  usernameHint,
  password,
  onPasswordChange,
  showPassword,
  onToggleShowPassword,
  recoveryEmail,
  onRecoveryEmailChange,
  phoneNumber,
  onPhoneNumberChange,
  onRequestNext,
  onGoToStep,
  refs,
}: SignupStepsProps) {
  return (
    <>
      <div
        id="signup-step-1"
        className={step === 0 ? undefined : 'hidden'}
        hidden={step !== 0}
        inert={step !== 0}
      >
        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="first_name">
            First name
          </label>
          <div className="btn-field-box">
            <input
              ref={refs.firstRef}
              className="input"
              id="first_name"
              type="text"
              placeholder="First name"
              required
              autoFocus
              value={firstName}
              onChange={(e) => onFirstNameChange(e.target.value)}
            />
          </div>
        </div>

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="last_name">
            Last name
          </label>
          <div className="btn-field-box">
            <input
              ref={refs.lastRef}
              className="input"
              id="last_name"
              type="text"
              placeholder="Last name"
              required
              value={lastName}
              onChange={(e) => onLastNameChange(e.target.value)}
            />
          </div>
        </div>

        <div className="auth-optional-action">
          <button
            type="button"
            id="signup-optional-toggle"
            aria-expanded={optionalOpen ? 'true' : 'false'}
            aria-controls="signup-optional-details"
            onClick={onToggleOptional}
          >
            <span>Fill optional details</span>
            <svg
              className="optional-chevron"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>

        <div id="signup-optional-details" hidden={!optionalOpen} inert={!optionalOpen}>
          <div className="auth-field-group">
            <label className="auth-field-label" htmlFor="birth-day">
              Date of birth (optional)
            </label>
            <div
              className="btn-field-box birthday-box"
              role="group"
              aria-label="Date of birth (optional)"
            >
              <input
                ref={refs.birthDayRef}
                className="input"
                id="birth-day"
                type="text"
                inputMode="numeric"
                maxLength={2}
                placeholder="Day"
                aria-label="Day"
                autoComplete="bday-day"
                value={birthDay}
                onChange={(e) => onBirthDayChange(e.target.value.replace(/\D/g, '').slice(0, 2))}
              />
              <input
                ref={refs.birthMonthRef}
                className="input"
                id="birth-month"
                type="text"
                inputMode="numeric"
                maxLength={2}
                placeholder="Month"
                aria-label="Month"
                autoComplete="bday-month"
                value={birthMonth}
                onChange={(e) => onBirthMonthChange(e.target.value.replace(/\D/g, '').slice(0, 2))}
              />
              <input
                ref={refs.birthYearRef}
                className="input"
                id="birth-year"
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="Year"
                aria-label="Year"
                autoComplete="bday-year"
                value={birthYear}
                onChange={(e) => onBirthYearChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </div>
            <input
              id="date_of_birth"
              type="hidden"
              value={readBirthDateParts(birthDay, birthMonth, birthYear).value || ''}
              readOnly
            />
          </div>
        </div>
      </div>

      <div id="signup-step-2" className={step === 1 ? undefined : 'hidden'} hidden={step !== 1}>
        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="username">
            Email or Username
          </label>
          <div className="btn-field-box">
            <input
              ref={refs.usernameRef}
              className="input mono"
              id="username"
              type="text"
              placeholder={`username@${BANSIFY_CONFIG.APP_DOMAIN}`}
              autoComplete="username"
              required
              maxLength={24}
              value={username}
              onChange={(e) => onUsernameChange(e.target.value)}
            />
          </div>
          <div
            className={`hint${usernameHint.status ? ` ${usernameHint.status}` : ''}`}
            id="username-hint"
            style={{ marginTop: 8 }}
          >
            {usernameHint.text}
          </div>
        </div>

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="password">
            Password
          </label>
          <div className="btn-field-box">
            <input
              ref={refs.passwordRef}
              className="input"
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
            />
            <button
              type="button"
              className="input-eye"
              data-eye="password"
              aria-label="Show password"
              onClick={onToggleShowPassword}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          </div>
        </div>
      </div>

      <div id="signup-step-3" className={step === 2 ? undefined : 'hidden'} hidden={step !== 2}>
        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="recovery_email">
            Recovery email
          </label>
          <div className="btn-field-box">
            <input
              ref={refs.recoveryRef}
              className="input"
              id="recovery_email"
              type="email"
              placeholder="yourname@gmail.com"
              required
              value={recoveryEmail}
              onChange={(e) => onRecoveryEmailChange(e.target.value)}
            />
          </div>
          <div className="hint" style={{ marginTop: 6 }}>
            Password reset link will be sent to this email.
          </div>
        </div>

        <div className="auth-field-group">
          <label className="auth-field-label" htmlFor="phone_number">
            Phone number (optional)
          </label>
          <div className="btn-field-box">
            <input
              className="input"
              id="phone_number"
              type="tel"
              placeholder="+91 9876543210"
              value={phoneNumber}
              onChange={(e) => onPhoneNumberChange(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div id="signup-step-1-actions" className={step === 0 ? undefined : 'hidden'} hidden={step !== 0}>
        <button
          type="button"
          className="btn btn-primary btn-block btn-lg auth-btn-outside"
          id="btn-step-1-next"
          onClick={onRequestNext}
        >
          <span>Next</span>
        </button>
        <GoogleButton errorStyle={{ margin: 0 }} />
      </div>

      <div id="signup-step-2-actions" className={step === 1 ? undefined : 'hidden'} hidden={step !== 1}>
        <button
          type="button"
          className="btn btn-primary btn-block btn-lg auth-btn-outside"
          id="btn-step-2-next"
          onClick={onRequestNext}
        >
          <span>Next</span>
        </button>
        <button
          type="button"
          className="btn-secondary-auth"
          id="btn-step-2-back"
          onClick={() => onGoToStep(0)}
        >
          <span>Back</span>
        </button>
      </div>

      <div id="signup-step-3-actions" className={step === 2 ? undefined : 'hidden'} hidden={step !== 2}>
        <button
          type="submit"
          className="btn btn-primary btn-block btn-lg auth-btn-outside"
          id="signup-btn"
          disabled={busy}
          aria-busy={busy ? 'true' : undefined}
        >
          {busy ? (
            <>
              <span className="spinner" /> Creating your account...
            </>
          ) : (
            <span>Create account</span>
          )}
        </button>
        <button
          type="button"
          className="btn-secondary-auth"
          id="btn-step-3-back"
          onClick={() => onGoToStep(1)}
        >
          <span>Back</span>
        </button>
      </div>
    </>
  );
}
