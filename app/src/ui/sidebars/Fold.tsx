import { ChevronRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import styles from './Fold.module.css';

interface FoldProps {
  title: string;
  startOpen?: boolean;
  children: ReactNode;
}

/** A section that opens and closes. After the start, only she decides whether it is open. */
export function Fold({ title, startOpen = false, children }: FoldProps) {
  const [openAtStart] = useState(startOpen);
  return (
    <details className={styles.fold} open={openAtStart}>
      <summary>
        <ChevronRight size={16} />
        {title}
      </summary>
      {children}
    </details>
  );
}
