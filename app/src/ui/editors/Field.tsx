import type { ReactNode } from 'react';
import styles from './Editors.module.css';

interface FieldProps {
  label: string;
  hint?: string | undefined;
  children: ReactNode;
}

export function Field({ label, hint, children }: FieldProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in as children
    <label className={styles.field}>
      {label}
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
