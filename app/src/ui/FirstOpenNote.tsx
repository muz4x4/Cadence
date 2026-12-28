import { useEffect, useState } from 'react';
import styles from './App.module.css';
import { OwnRiskLine } from './common/OwnRiskLine';

const KEY = 'cadence.grid.opened';

/** One line, the first time Cadence opens on a device. It needs no tap. */
export function FirstOpenNote() {
  const [isFirst] = useState(() => localStorage.getItem(KEY) === null);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, 'yes');
    } catch {
      // On a full device it shows again next time.
    }
  }, []);
  if (!isFirst) return null;
  return <OwnRiskLine className={styles.firstOpen} />;
}
