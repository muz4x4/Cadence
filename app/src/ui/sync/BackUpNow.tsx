import { useState } from 'react';
import type { Plan } from '../../domain/types';
import { type BackUpOutcome, backUpNow } from '../../sync/backUpNow';
import type { DeviceBackups } from '../../sync/deviceBackups';
import type { DriveBackups } from '../../sync/driveBackups';
import { account } from '../../sync/services';
import controls from '../common/controls.module.css';
import styles from './BackUpNow.module.css';

interface BackUpNowProps {
  plan: Plan;
  onDevice: DeviceBackups;
  inDrive: DriveBackups;
  onDone: () => void;
}

export function BackUpNow({ plan, onDevice, inDrive, onDone }: BackUpNowProps) {
  const [outcome, setOutcome] = useState<BackUpOutcome | 'working' | null>(null);
  const backUp = async () => {
    setOutcome('working');
    setOutcome(await backUpNow(plan, { onDevice, inDrive }, account));
    onDone();
  };
  return (
    <div className={styles.line}>
      <button type="button" className={controls.button} disabled={outcome === 'working'} onClick={backUp}>
        Back up now
      </button>
      <p role="status">{outcome === 'working' ? 'Backing up…' : outcome && describe(outcome)}</p>
    </div>
  );
}

function describe({ onDevice, inDrive }: BackUpOutcome): string {
  if (onDevice === 'saved') {
    if (inDrive === 'saved') return 'Backed up on this device and in Google Drive.';
    if (inDrive === 'signed out')
      return 'Backed up on this device only, as you aren’t signed in to Google Drive.';
    return 'Backed up on this device, but not in Google Drive. Check that you’re online, then try again.';
  }
  if (inDrive === 'saved') return 'Backed up in Google Drive, but it couldn’t be saved on this device.';
  return 'Nothing was backed up. Please try again.';
}
