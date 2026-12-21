/** UI regressions: clear account creation, optional signup birthday, step-scoped methods. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('entry tabs say Create New while preserving the existing /signup route', () => {
  const layout = read('src/components/AuthLayout.tsx');
  assert.match(layout, /to=\{signupHref\}[\s\S]*?>\s*Create New\s*<\/Link>/);
  assert.doesNotMatch(layout, />\s*Sign Up\s*<\/Link>/);
  assert.match(read('src/pages/SigninPage.tsx'), /activeTab="signin"/);
  assert.match(read('src/pages/SignupPage.tsx'), /activeTab="signup"/);
});

test('native birthday is optional and collapsed; Google onboarding still asks for no birthday', () => {
  const steps = read('src/pages/auth/SignupSteps.tsx');
  assert.match(steps, /id="signup-optional-toggle"/);
  assert.match(steps, /aria-expanded=\{optionalOpen \? 'true' : 'false'\}/);
  assert.match(steps, /aria-controls="signup-optional-details"/);
  assert.match(steps, /id="signup-optional-details" hidden=\{!optionalOpen\} inert=\{!optionalOpen\}/);
  assert.match(steps, /id="date_of_birth"\s+type="hidden"/);
  for (const part of ['day', 'month', 'year']) {
    assert.match(steps, new RegExp(`id="birth-${part}"[\\s\\S]*?type="text"[\\s\\S]*?inputMode="numeric"`));
  }
  assert.doesNotMatch(steps, /type="date"/);
  assert.doesNotMatch(steps, /id="date_of_birth"[^>]*required/);
  assert.ok(steps.indexOf('id="last_name"') < steps.indexOf('id="signup-optional-toggle"'));
  assert.ok(steps.indexOf('id="signup-optional-toggle"') < steps.indexOf('id="btn-step-1-next"'));
  assert.doesNotMatch(read('src/pages/GoogleAuthPage.tsx'), /date_of_birth|google-dob|date of birth/i);
});

test('Create New combines email and one password without confirmation, strength meter or an extra step', () => {
  const steps = read('src/pages/auth/SignupSteps.tsx');
  const credentials = steps.slice(steps.indexOf('id="signup-step-2"'), steps.indexOf('id="signup-step-3"'));
  assert.match(credentials, /id="username"/);
  assert.match(credentials, /id="password"/);
  assert.doesNotMatch(steps, /confirm_password|strength-fill|strength-text|signup-step-4|mixed case/i);
  assert.doesNotMatch(read('src/pages/SignupPage.tsx'), /confirmInput|initPasswordStrengthMeter|strong password/);
});

test('Create New places Google below Next and inside first-step actions only', () => {
  const steps = read('src/pages/auth/SignupSteps.tsx');
  const firstActions = steps.slice(steps.indexOf('id="signup-step-1-actions"'), steps.indexOf('id="signup-step-2-actions"'));
  assert.ok(firstActions.indexOf('btn-step-1-next') < firstActions.indexOf('<GoogleButton'));
  assert.equal((steps.match(/<GoogleButton/g) || []).length, 1);
  const googleBtn = read('src/components/GoogleButton.tsx');
  assert.match(googleBtn, /id="google-entry-options"/);
  assert.match(googleBtn, /id="btn-google-entry"/);
  assert.match(googleBtn, /auth-separator/);
});

test('sign-in shows identifier and password together with recovery and Google options', () => {
  const signin = read('src/pages/SigninPage.tsx');
  const form = signin.slice(signin.indexOf('id="signin-form"'), signin.indexOf('</form>', signin.indexOf('id="signin-form"')));
  assert.match(form, /htmlFor="identifier"/);
  assert.match(form, /htmlFor="password"/);
  assert.ok(form.indexOf('htmlFor="identifier"') < form.indexOf('htmlFor="password"'));
  assert.match(form, /Forgot password\?/);
  assert.match(form, /<GoogleButton/);
  assert.match(form, /addMode \? 'Add account' : 'Sign In'/);
  assert.match(form, /Your current account stays signed in/);
  assert.match(signin, /title=\{addMode && mode === 'signin' \? 'Add another account'/);
  assert.match(signin, /const path = addMode \? '\/auth\/signin\?add=1' : '\/auth\/signin'/);
  assert.match(read('src/lib/common.ts'), /if \(add \|\| form\) \{\s*return \{ authenticated: false, user: null, showChooser: false \};/);
  assert.doesNotMatch(form, /step-identifier|step-password|Checking\.\.\.|setStep/);
});

test('unverified signup recovery emails can be sent for in-place verification from Security settings', () => {
  const dialogs = read('src/pages/dashboard/ProfileSecurityDialogs.tsx');
  assert.match(dialogs, /const verifyExisting = user\.recovery_email_verified !== true && Boolean\(existingEmail\)/);
  assert.match(dialogs, /useState\(verifyExisting \? existingEmail : ''\)/);
  assert.match(dialogs, /Recovery email to verify or replace/);
  assert.match(read('src/pages/VerifyRecoveryPage.tsx'), /window\.location\.href = '\/me#security'/);
});

test('Security offers password reset only when a password and verified recovery address exist', () => {
  const security = read('src/pages/dashboard/SecurityTab.tsx');
  assert.match(security, /user\.has_password !== false && user\.recovery_email_verified === true/);
  assert.match(security, /api\.post\('\/auth\/forgot-password', \{ username: user\.username \}\)/);
  assert.match(security, /Forgot password\? Send reset link/);
  assert.match(security, /onOpenDialog\(\{ type: 'password' \}\)/);
  assert.match(security, /onOpenDialog\(\{ type: 'recovery' \}\)/);
  assert.match(security, /className="btn btn-tonal security-reset-button" disabled=\{busy\}/);
  assert.match(read('src/styles/dashboard.css'), /\.security-reset-button \{[^}]*padding: 11px 18px/);
  assert.match(read('src/pages/auth/ForgotPasswordView.tsx'), /identifier: clean/);
});

test('Sign In and Create New share a field rhythm without stacked recovery/action margins', () => {
  const shared = read('src/styles/auth-legacy.css');
  assert.match(shared, /--auth-field-gap: 12px/);
  assert.match(shared, /--auth-label-gap: 6px/);
  const signin = read('src/pages/SigninPage.tsx');
  assert.equal((signin.match(/className="auth-recovery-action"/g) || []).length, 1);
  assert.doesNotMatch(signin, /marginTop:\s*4,\s*marginBottom:\s*14/);
  const signinCss = read('src/styles/signin.css');
  assert.match(signinCss, /\.auth-recovery-action\s*\{[^}]*margin: 0 0 var\(--auth-field-gap, 12px\)/);
  assert.match(signinCss, /#signin-btn\s*\{[^}]*margin-top: 0/);
  assert.match(read('src/styles/signup.css'), /#signup-form \.auth-btn-outside\s*\{[^}]*margin-top: 0/);
});
