import type { ReactNode } from 'react';
import type { Panel } from '../../state/useViewState';
import controls from './controls.module.css';
import styles from './PanelButton.module.css';

interface PanelButtonProps {
  panel: Panel;
  label: string;
  count?: number;
  openPanels: readonly Panel[];
  onOpen: (panel: Panel) => void;
  children: ReactNode;
}

/** Opens a sidebar. An open one has its own close button. */
export function PanelButton({ panel, label, count = 0, openPanels, onOpen, children }: PanelButtonProps) {
  if (openPanels.includes(panel)) return null;
  return (
    <button
      type="button"
      className={`${controls.iconButton} ${styles.panelButton}`}
      aria-label={label}
      title={label}
      onClick={() => onOpen(panel)}
    >
      {children}
      {count > 0 && <span className={styles.badge}>{count}</span>}
    </button>
  );
}
