import { useState } from 'react';

interface DataFailureBoxProps {
  message?: string;
  onRetry: () => Promise<void> | void;
}

export function DataFailureBox({ message, onRetry }: DataFailureBoxProps) {
  const [retrying, setRetrying] = useState(false);

  async function handleRetry() {
    if (retrying) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div role="alert">
      <p className="text-sm">{message || 'Could not load this information. Please try again.'}</p>
      <button
        type="button"
        className="btn btn-tonal btn-sm"
        disabled={retrying}
        onClick={handleRetry}
      >
        {retrying ? 'Retrying…' : 'Retry'}
      </button>
    </div>
  );
}
