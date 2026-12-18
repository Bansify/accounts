/** Birth date validation helper shared between Sign Up and Dashboard dialogs. */
export function latestBirthDate(): string {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function birthDateError(value: string, badInput = false): string {
  if (!value && !badInput) return '';
  const date = new Date(`${value}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value <= latestBirthDate()
    ? ''
    : 'Please enter a valid date of birth in the past.';
}

export function readBirthDateParts(
  rawDay: string,
  rawMonth: string,
  rawYear: string,
): { value: string; error: string; focusId: string } {
  const day = rawDay.trim();
  const month = rawMonth.trim();
  const year = rawYear.trim();
  const blank = !day && !month && !year;
  const complete = /^\d{1,2}$/.test(day) && /^\d{1,2}$/.test(month) && /^\d{4}$/.test(year);
  const value = blank
    ? ''
    : complete
      ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
      : 'incomplete';
  const focusId = !day
    ? 'birth-day'
    : !month
      ? 'birth-month'
      : !year
        ? 'birth-year'
        : 'birth-day';
  return { value, error: birthDateError(value), focusId };
}
