import { Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './Fold.module.css';

interface FoldProps {
  title: string;
  /** Shown beside the title, so that what is inside counts even while closed. */
  count?: number;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A section that opens and closes. */
export function Fold({ title, count = 0, isOpen, onToggle, children }: FoldProps) {
  const Sign = isOpen ? Minus : Plus;
  return (
    <section>
      <h3>
        <button type="button" className={styles.heading} aria-expanded={isOpen} onClick={onToggle}>
          <Sign size={16} />
          <span className={styles.title}>{title}</span>
          {count > 0 && <span className={styles.count}>{count}</span>}
        </button>
      </h3>
      {isOpen && children}
    </section>
  );
}
