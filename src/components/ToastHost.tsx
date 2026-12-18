import { useEffect, useState } from 'react';
import { onToast } from '../lib/common.ts';
import type { ToastItem } from '../lib/common.ts';
import { Icon } from './Icon.tsx';

export function ToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    return onToast((item) => {
      setToasts((prev) => [...prev, item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 4200);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-wrap" aria-live="polite">
      {toasts.map((item) => (
        <div
          key={item.id}
          className={`toast ${item.type}`}
          role={item.type === 'error' ? 'alert' : 'status'}
        >
          <Icon name={item.type === 'error' ? 'error' : 'check_circle'} size={18} />
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}
