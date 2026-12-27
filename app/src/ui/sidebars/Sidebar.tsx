import { PanelLeftClose, PanelRightClose } from 'lucide-react';
import type { ReactNode } from 'react';
import controls from '../common/controls.module.css';
import styles from './Sidebar.module.css';

interface SidebarProps {
  title: string;
  side: 'left' | 'right';
  onClose: () => void;
  children: ReactNode;
}

/** The frame every sidebar shares. On small screens it lies over the grid. */
export function Sidebar({ title, side, onClose, children }: SidebarProps) {
  const CloseIcon = side === 'left' ? PanelLeftClose : PanelRightClose;
  return (
    <aside className={styles.sidebar} data-side={side} aria-label={title}>
      <header className={styles.header}>
        <h2>{title}</h2>
        <button
          type="button"
          className={controls.iconButton}
          aria-label={`Close ${title.toLowerCase()}`}
          onClick={onClose}
        >
          <CloseIcon size={18} />
        </button>
      </header>
      {children}
    </aside>
  );
}
