import { type ReactNode, useEffect, useState } from 'react';
import styles from './ConfirmButton.module.css';

interface ConfirmButtonProps {
  className: string | undefined;
  /** What the second press says. */
  question: string;
  label?: string;
  onConfirm: () => void;
  children: ReactNode;
}

/** The second press must come after this, so a double tap doesn't confirm. */
const DOUBLE_TAP_MS = 500;
const ASKS_FOR_MS = 5000;

/** Asks once more before doing something that can't be undone. */
export function ConfirmButton({ className, question, label, onConfirm, children }: ConfirmButtonProps) {
  /** When she first pressed it, or null if she hasn't. */
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const isAsking = askedAt !== null;

  useEffect(() => {
    if (!isAsking) return;
    const timer = setTimeout(() => setAskedAt(null), ASKS_FOR_MS);
    return () => clearTimeout(timer);
  }, [isAsking]);

  return (
    <button
      type="button"
      className={`${className} ${isAsking ? styles.asking : ''}`}
      aria-label={isAsking ? question : label}
      onClick={({ timeStamp }) => {
        if (askedAt === null) setAskedAt(timeStamp);
        else if (timeStamp - askedAt > DOUBLE_TAP_MS) onConfirm();
      }}
      onBlur={() => setAskedAt(null)}
    >
      {isAsking ? question : children}
    </button>
  );
}
