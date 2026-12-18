/** Keep Enter scoped to the visible form and allow only one pending action at a time. */
export function isActiveForm(form: HTMLElement | null | undefined): boolean {
  return !!form && form.isConnected !== false && !form.closest?.('[hidden], .hidden, [inert]');
}

export function bindFormSubmit(
  form: HTMLFormElement | null | undefined,
  action: (event: Event, activeCheck: () => boolean) => Promise<boolean | void> | boolean | void,
) {
  if (!form) return;
  let busy = false;
  let finished = false;
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    const input = event.target as HTMLElement | null;
    if (input?.tagName === 'BUTTON' && event.repeat) {
      event.preventDefault();
      return;
    }
    if (
      input?.tagName !== 'INPUT' ||
      ['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color'].includes(
        (input as HTMLInputElement).type,
      )
    ) {
      return;
    }
    event.preventDefault();
    if (
      event.repeat ||
      busy ||
      finished ||
      (input as HTMLInputElement).disabled ||
      !isActiveForm(form) ||
      input.closest?.('[hidden], .hidden, [inert]')
    ) {
      return;
    }
    form.requestSubmit();
  });

  async function run(
    fn: (event: Event, activeCheck: () => boolean) => Promise<boolean | void> | boolean | void,
    event: Event,
  ) {
    if (busy || finished || !isActiveForm(form)) return;
    busy = true;
    form!.setAttribute?.('aria-busy', 'true');
    const buttons = [...(form!.querySelectorAll?.('button') || [])].map(
      (button) => [button, button.disabled] as [HTMLButtonElement, boolean],
    );
    buttons.forEach(([button]) => {
      button.disabled = true;
    });
    try {
      finished = (await fn(event, () => isActiveForm(form))) === true;
    } finally {
      busy = false;
      if (finished) {
        buttons.forEach(([button]) => {
          button.disabled = true;
        });
      } else {
        buttons.forEach(([button, disabled]) => {
          button.disabled = disabled;
        });
        form!.removeAttribute?.('aria-busy');
      }
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    return run(action, event);
  });
  return (alternateAction: (event: Event, activeCheck: () => boolean) => Promise<boolean | void> | boolean | void) =>
    run(alternateAction, new Event('submit'));
}
