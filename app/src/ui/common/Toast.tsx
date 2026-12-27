import { useEffect } from 'react';
import type { Plan } from '../../domain/types';
import styles from './Toast.module.css';

export interface ToastMessage {
  readonly text: string;
  readonly action?: {
    readonly label: string;
    readonly run: () => void;
    /** The plan it applies to. The message goes once the plan has changed again. */
    readonly lastsUntilAfter: Plan;
  };
}

const SHOWN_FOR_MS = 8000;

export function Toast({ message, onClose }: { message: ToastMessage; onClose: () => void }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new message starts the clock again
  useEffect(() => {
    const timer = setTimeout(onClose, SHOWN_FOR_MS);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  const { text, action } = message;
  return (
    <div className={styles.toast} role="status">
      <span>{text}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.run();
            onClose();
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
