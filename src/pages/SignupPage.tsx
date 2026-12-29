import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout.tsx';
import { api, clearTokens } from '../lib/api.ts';
import { safeNextUrl } from '../lib/accounts.ts';
import { isInternalAccountHubPath, mePathForAuthuser } from '../lib/authuser.ts';
import { readBirthDateParts } from '../lib/birthDate.ts';
import { redirectIfAuthed, toast } from '../lib/common.ts';
import { BANSIFY_CONFIG } from '../lib/config.ts';
import { SignupSteps } from './auth/SignupSteps.tsx';
import { SignupSyncPinStep } from './auth/SignupSyncPinStep.tsx';

const STEP_DESCRIPTIONS = [
  'Enter your first and last name.',
  'Choose your Bansify email address and password.',
  'Recovery information to keep your account safe.',
  'Set a 6-digit Encryption Sync PIN (optional).',
];

export function SignupPage() {
  const routerLocation = useLocation();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [optionalOpen, setOptionalOpen] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDay, setBirthDay] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [birthYear, setBirthYear] = useState('');

  const [username, setUsername] = useState('');
  const [usernameHint, setUsernameHint] = useState<{
    text: string;
    status: '' | 'ok' | 'bad';
  }>({
    text: '3-24 characters: letters and numbers only',
    status: '',
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [recoveryEmail, setRecoveryEmail] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [postSignup, setPostSignup] = useState<{ accountId: string; redirectUrl: string } | null>(null);

  const firstRef = useRef<HTMLInputElement>(null);
  const lastRef = useRef<HTMLInputElement>(null);
  const birthDayRef = useRef<HTMLInputElement>(null);
  const birthMonthRef = useRef<HTMLInputElement>(null);
  const birthYearRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const recoveryRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const usernameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const usernameRevisionRef = useRef(0);
  const currentUsernameRef = useRef(username);
  currentUsernameRef.current = username;
  const inFlightRef = useRef(false);

  useEffect(() => {
    redirectIfAuthed();
  }, []);

  useEffect(() => {
    return () => {
      if (usernameTimerRef.current) clearTimeout(usernameTimerRef.current);
    };
  }, []);

  function focusField(fieldId: string) {
    const map: Record<string, React.RefObject<HTMLInputElement | null>> = {
      first_name: firstRef,
      last_name: lastRef,
      'birth-day': birthDayRef,
      'birth-month': birthMonthRef,
      'birth-year': birthYearRef,
      username: usernameRef,
      password: passwordRef,
      recovery_email: recoveryRef,
    };
    setTimeout(() => map[fieldId]?.current?.focus(), 0);
  }

  function goToStep(nextStep: 0 | 1 | 2, shouldFocus = true) {
    setError('');
    setStep(nextStep);
    if (shouldFocus) {
      focusField(['first_name', 'username', 'recovery_email'][nextStep]);
    }
  }

  function handleUsernameChange(raw: string) {
    const reqRev = ++usernameRevisionRef.current;
    let val = raw.toLowerCase();
    if (val.includes('@')) val = val.split('@')[0];
    const clean = val.replace(/[^a-z0-9]/g, '');
    setUsername(clean);
    if (usernameTimerRef.current) clearTimeout(usernameTimerRef.current);

    if (clean.length < 3) {
      setUsernameHint({
        text: '3-24 characters: letters and numbers only',
        status: '',
      });
      return;
    }

    setUsernameHint({ text: 'Checking availability...', status: '' });
    usernameTimerRef.current = setTimeout(async () => {
      const res = await api.get<{ available?: boolean; error?: string }>(
        `/auth/check-username?username=${encodeURIComponent(clean)}`,
      );
      if (reqRev !== usernameRevisionRef.current || currentUsernameRef.current !== clean) return;
      if (res.ok && res.data) {
        if (res.data.available) {
          setUsernameHint({
            text: `✓ ${clean}@${BANSIFY_CONFIG.APP_DOMAIN} is available!`,
            status: 'ok',
          });
        } else {
          setUsernameHint({
            text: res.data.error
              ? `✗ ${res.data.error}`
              : `✗ "${clean}" is already taken.`,
            status: 'bad',
          });
        }
      }
    }, 450);
  }

  function showFormError(msg: string, targetStep?: 0 | 1 | 2, fieldId?: string) {
    if (targetStep !== undefined) {
      setStep(targetStep);
    }
    if (fieldId?.startsWith('birth-')) {
      setOptionalOpen(true);
    }
    setError(msg);
    if (fieldId) focusField(fieldId);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlightRef.current) return;

    if (step === 0) {
      if (!firstName.trim() || !lastName.trim()) {
        setError('Please enter both your first and last name.');
        (!firstName.trim() ? firstRef : lastRef).current?.focus();
        return;
      }
      const bday = readBirthDateParts(birthDay, birthMonth, birthYear);
      if (bday.error) {
        setOptionalOpen(true);
        setError(bday.error);
        if (bday.focusId) focusField(bday.focusId);
        return;
      }
      goToStep(1);
      return;
    }

    if (step === 1) {
      const clean = username.trim().toLowerCase().split('@')[0];
      setUsername(clean);
      if (!/^[a-z0-9]{3,24}$/.test(clean)) {
        setError('Username must be 3-24 characters: letters and numbers only.');
        usernameRef.current?.focus();
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        passwordRef.current?.focus();
        return;
      }
      goToStep(2);
      return;
    }

    setError('');
    const fName = firstName.trim();
    const lName = lastName.trim();
    let uName = username.trim().toLowerCase();
    if (uName.includes('@')) uName = uName.split('@')[0];
    const bday = readBirthDateParts(birthDay, birthMonth, birthYear);
    const recEmail = recoveryEmail.trim();

    if (!fName || !lName) {
      showFormError('First and last name are required.', 0, !fName ? 'first_name' : 'last_name');
      return;
    }
    if (bday.error) {
      showFormError(bday.error, 0, bday.focusId);
      return;
    }
    if (!/^[a-z0-9]{3,24}$/.test(uName)) {
      showFormError('Username must be 3-24 characters: letters and numbers only.', 1, 'username');
      return;
    }
    if (password.length < 8) {
      showFormError('Password must be at least 8 characters.', 1, 'password');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recEmail)) {
      showFormError('Please enter a valid recovery email (e.g. your Gmail).', 2, 'recovery_email');
      return;
    }

    const params = new URLSearchParams(routerLocation.search);
    const addMode = params.get('add') === '1';
    const path = addMode ? '/auth/signup?add=1' : '/auth/signup';

    inFlightRef.current = true;
    setBusy(true);
    clearTokens();
    try {
      const res = await api.post<{ authuser?: number; user?: { id?: string } }>(path, {
        first_name: fName,
        last_name: lName,
        username: uName,
        password,
        ...(bday.value ? { date_of_birth: bday.value } : {}),
        recovery_email: recEmail,
        remember: true,
        add: addMode,
      });

      if (!res.ok) {
        setError(res.error || 'Could not create account. Please try again.');
        return;
      }

      const authuser = Number.isInteger(res.data?.authuser) ? Number(res.data?.authuser) : 0;
      const defaultMe = mePathForAuthuser(authuser);
      const next = params.get('next');
      const redirectUrl =
        !next || isInternalAccountHubPath(next) ? defaultMe : safeNextUrl(next, defaultMe);
      const createdAccountId = String(res.data?.user?.id || '').trim();

      toast(`Account created! Welcome to Bansify, ${fName}!`);
      if (createdAccountId) {
        setPostSignup({ accountId: createdAccountId, redirectUrl });
        return;
      }
      setTimeout(() => {
        window.location.href = redirectUrl;
      }, 600);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      activeTab="signup"
      subtitle={postSignup ? STEP_DESCRIPTIONS[3] : STEP_DESCRIPTIONS[step]}
      subtitleId="signup-header-desc"
      subtitleNoSnippet
      containerStyle={{ maxWidth: 440 }}
      bodyClasses={['page-signup']}
      htmlClasses={['page-signup']}
      pageTitle="Bansify Account"
    >
      {postSignup ? (
        <SignupSyncPinStep
          accountId={postSignup.accountId}
          onComplete={() => {
            window.location.href = postSignup.redirectUrl;
          }}
        />
      ) : (
      <form
        ref={formRef}
        id="signup-form"
        noValidate
        style={{ width: '100%' }}
        data-nosnippet
        onSubmit={handleSubmit}
      >
        {error && (
          <div id="alert-signup" className="alert alert-error" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <SignupSteps
          step={step}
          busy={busy}
          optionalOpen={optionalOpen}
          onToggleOptional={() => {
            setOptionalOpen((prev) => {
              const next = !prev;
              if (next) setTimeout(() => birthDayRef.current?.focus(), 0);
              return next;
            });
          }}
          firstName={firstName}
          onFirstNameChange={setFirstName}
          lastName={lastName}
          onLastNameChange={setLastName}
          birthDay={birthDay}
          onBirthDayChange={setBirthDay}
          birthMonth={birthMonth}
          onBirthMonthChange={setBirthMonth}
          birthYear={birthYear}
          onBirthYearChange={setBirthYear}
          username={username}
          onUsernameChange={handleUsernameChange}
          usernameHint={usernameHint}
          password={password}
          onPasswordChange={setPassword}
          showPassword={showPassword}
          onToggleShowPassword={() => setShowPassword((v) => !v)}
          recoveryEmail={recoveryEmail}
          onRecoveryEmailChange={setRecoveryEmail}
          onRequestNext={() => formRef.current?.requestSubmit()}
          onGoToStep={(next) => goToStep(next)}
          refs={{
            firstRef,
            lastRef,
            birthDayRef,
            birthMonthRef,
            birthYearRef,
            usernameRef,
            passwordRef,
            recoveryRef,
          }}
        />
      </form>
      )}
    </AuthLayout>
  );
}
