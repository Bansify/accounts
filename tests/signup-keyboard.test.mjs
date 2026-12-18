import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { birthDateError, readBirthDateParts } from '../src/lib/birthDate.ts';
import { bindFormSubmit } from '../src/lib/formSubmit.ts';

const signupPage = readFileSync(new URL('../src/pages/SignupPage.tsx', import.meta.url), 'utf8');
const signupSteps = readFileSync(new URL('../src/pages/auth/SignupSteps.tsx', import.meta.url), 'utf8');

test('Create New steps enforce sequential validation, inert hidden steps, and exact field focus', () => {
  assert.match(signupPage, /if \(step === 0\)[\s\S]*?goToStep\(1\)/);
  assert.match(signupPage, /if \(step === 1\)[\s\S]*?goToStep\(2\)/);
  assert.match(signupPage, /focusField\(\['first_name', 'username', 'recovery_email'\]\[nextStep\]\)/);
  assert.match(signupSteps, /id="signup-step-1"[\s\S]*?hidden=\{step !== 0\}[\s\S]*?inert=\{step !== 0\}/);
  assert.match(signupPage, /if \(bday\.error\) \{[\s\S]*?setOptionalOpen\(true\);[\s\S]*?focusField\(bday\.focusId\)/);
});

test('optional details disclosure expands/collapses without advancing and retains birthday parts', () => {
  assert.match(signupSteps, /id="signup-optional-toggle"/);
  assert.match(signupSteps, /id="signup-optional-details" hidden=\{!optionalOpen\} inert=\{!optionalOpen\}/);
  assert.match(signupSteps, /id="date_of_birth"\s+type="hidden"/);
  assert.equal(readBirthDateParts('29', '02', '2000').value, '2000-02-29');
  assert.equal(readBirthDateParts('29', '02', '2000').error, '');
});

test('blank birthday is valid, but impossible/future dates and partial date input are not', () => {
  assert.equal(birthDateError(''), '');
  assert.equal(birthDateError('2000-02-29'), '');
  for (const value of ['2023-02-29', '2024-02-31', '2999-01-01', 'not-a-date']) {
    assert.match(birthDateError(value), /valid date of birth/);
  }
  assert.match(birthDateError('', true), /valid date of birth/);
  const partial = readBirthDateParts('29', '2', '');
  assert.equal(partial.focusId, 'birth-year');
  assert.match(partial.error, /valid date of birth/);
  const badLeap = readBirthDateParts('29', '02', '2001');
  assert.match(badLeap.error, /valid date of birth/);
});

test('bindFormSubmit guards hidden/inert steps and duplicate/repeat Enter submissions', async () => {
  const listeners = {};
  const form = {
    hidden: false, isConnected: true,
    closest: () => null, querySelectorAll: () => [],
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    requestSubmit: () => listeners.submit({ preventDefault() {} }),
  };
  let submits = 0;
  bindFormSubmit(form, () => { submits++; });
  const textTarget = { tagName: 'INPUT', type: 'text', closest: () => null };
  listeners.keydown({ key: 'Enter', repeat: false, target: textTarget, preventDefault() {} });
  listeners.keydown({ key: 'Enter', repeat: true, target: textTarget, preventDefault() {} });
  listeners.keydown({ key: 'Enter', repeat: false, target: { tagName: 'INPUT', type: 'text', closest: () => ({ inert: true }) }, preventDefault() {} });
  await Promise.resolve();
  assert.equal(submits, 1);
});
