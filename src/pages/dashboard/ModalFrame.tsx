import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { bansifyEmail } from '../../lib/config.ts';

interface ModalFrameProps {
  title: string;
  sub?: string;
  user: UserProfile;
  danger?: boolean;
  busy?: boolean;
  isDirty?: boolean;
  error?: string;
  onClose: () => void;
  actions?: ReactNode;
  cancelLabel?: string | null;
  children: ReactNode;
}

export function ModalFrame({
  title,
  sub = 'Manage settings for the selected account.',
  user,
  danger = false,
  busy = false,
  isDirty = false,
  error = '',
  onClose,
  actions,
  cancelLabel = 'Cancel',
  children,
}: ModalFrameProps) {
  const [discardVisible, setDiscardVisible] = useState(false);
  const [localError, setLocalError] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const combinedError = localError || error;

  function getFocusable(): HTMLElement[] {
    const root = rootRef.current;
    if (!root) return [];
    return [...root.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex]')].filter(
      (node) =>
        !(node as HTMLButtonElement).disabled &&
        (node as HTMLInputElement).type !== 'hidden' &&
        node.tabIndex >= 0 &&
        node.getClientRects().length > 0,
    );
  }

  function requestClose() {
    if (busy) {
      setLocalError('Please wait for the current request to finish.');
      return;
    }
    if (isDirty) {
      setDiscardVisible(true);
      setTimeout(() => keepEditingRef.current?.focus(), 0);
      return;
    }
    onClose();
  }

  useEffect(() => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const bgRoot = document.getElementById('dash-root') as (HTMLElement & { inert: boolean }) | null;
    const prevInert = bgRoot?.inert ?? false;
    if (bgRoot) bgRoot.inert = true;

    const syncViewport = () => {
      const root = rootRef.current;
      if (root && window.visualViewport) {
        root.style.setProperty('--modal-viewport', `${window.visualViewport.height}px`);
        root.style.setProperty('--modal-offset', `${window.visualViewport.offsetTop || 0}px`);
      }
    };
    syncViewport();
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);

    const focusTimer = window.setTimeout(() => {
      const nodes = getFocusable();
      const firstInput = nodes.find((n) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(n.tagName));
      (firstInput || nodes[0] || modalRef.current)?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      if (bgRoot) bgRoot.inert = prevInert;
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
      const prev = triggerRef.current;
      if (prev?.isConnected && !prev.closest?.('[inert],.hidden')) {
        prev.focus?.({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
        return;
      }
      if (event.key === 'Tab') {
        const nodes = getFocusable();
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (
          !nodes.length ||
          !rootRef.current?.contains(document.activeElement) ||
          (event.shiftKey ? document.activeElement === first : document.activeElement === last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
      if (
        event.key === 'Enter' &&
        !event.defaultPrevented &&
        !event.isComposing &&
        (event.target as HTMLElement)?.tagName === 'INPUT' &&
        !['file', 'range', 'checkbox'].includes((event.target as HTMLInputElement).type) &&
        !(event.target as HTMLElement).closest('form')
      ) {
        event.preventDefault();
        if (!event.repeat && !busy) {
          rootRef.current
            ?.querySelector<HTMLButtonElement>('.modal-actions .btn-primary:not(:disabled)')
            ?.click();
        }
      }
    }

    function handleFocusIn(event: FocusEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        (getFocusable()[0] || modalRef.current)?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, [busy, isDirty]);

  return (
    <div id="dialog-root" ref={rootRef} aria-busy={busy ? 'true' : undefined}>
      <div
        className="modal-backdrop"
        id="modal-backdrop"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <div
          ref={modalRef}
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          aria-describedby="modal-description"
          tabIndex={-1}
        >
          <div
            className="modal-title"
            id="modal-title"
            style={danger ? { color: 'var(--danger)' } : undefined}
          >
            {title}
          </div>
          <p className="modal-account">
            For <strong>{bansifyEmail(user.username)}</strong>
          </p>
          <div className="modal-sub" id="modal-description">
            {sub}
          </div>
          <div id="modal-body">{children}</div>
          <p
            id="modal-error"
            className="dialog-error"
            role="alert"
            tabIndex={-1}
            hidden={!combinedError}
          >
            {combinedError}
          </p>
          <div className="modal-actions">
            {cancelLabel !== null && (
              <button type="button" className="btn btn-text" data-close-modal onClick={requestClose}>
                {cancelLabel}
              </button>
            )}
            {actions}
          </div>
          <div id="discard-changes" className="discard-changes" hidden={!discardVisible} role="alert">
            <p>Discard unsaved changes?</p>
            <button
              ref={keepEditingRef}
              type="button"
              className="btn btn-tonal"
              id="keep-editing"
              onClick={() => {
                setDiscardVisible(false);
                (getFocusable()[0] || modalRef.current)?.focus();
              }}
            >
              Keep editing
            </button>
            <button
              type="button"
              className="btn btn-danger-text"
              id="discard-editing"
              onClick={() => {
                if (!busy) onClose();
              }}
            >
              Discard changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
