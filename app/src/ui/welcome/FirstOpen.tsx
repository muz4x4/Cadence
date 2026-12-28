import { useEffect, useState } from 'react';
import appStyles from '../App.module.css';
import { OwnRiskLine } from '../common/OwnRiskLine';
import { Welcome } from './Welcome';

const KEY = 'cadence.grid.opened';

/** The first time Cadence opens on a device: a welcome if nothing is saved here yet, or else one line. */
export function FirstOpen({ isNew }: { isNew: boolean }) {
  const [isFirst] = useState(() => localStorage.getItem(KEY) === null);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, 'yes');
    } catch {
      // On a full device it shows again next time.
    }
  }, []);
  if (!isFirst) return null;
  return isNew ? <Welcome /> : <OwnRiskLine className={appStyles.firstOpen} />;
}
