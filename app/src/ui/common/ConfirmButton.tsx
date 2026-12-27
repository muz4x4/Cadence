import { type ReactNode, useState } from 'react';

interface ConfirmButtonProps {
  className: string | undefined;
  /** What the second press says. */
  question: string;
  label?: string;
  onConfirm: () => void;
  children: ReactNode;
}

/** Asks once more before doing something that can't be undone. */
export function ConfirmButton({ className, question, label, onConfirm, children }: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false);
  return (
    <button
      type="button"
      className={className}
      style={asking ? { width: 'auto', paddingInline: 8, color: '#b42323' } : undefined}
      aria-label={asking ? question : label}
      onClick={() => (asking ? onConfirm() : setAsking(true))}
      onBlur={() => setAsking(false)}
    >
      {asking ? question : children}
    </button>
  );
}
