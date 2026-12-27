import { useLoaded } from '../common/useLoaded';
import styles from './Help.module.css';

/** Shown here because on a home screen the page itself would open with no way back to the plan. */
export function Licences() {
  const text = useLoaded(async () => {
    const file = await fetch('licences.txt');
    if (!file.ok) throw new Error('The licences could not be fetched');
    return file.text();
  });
  if (text === 'loading') return <p>Loading…</p>;
  if (text === 'failed')
    return <p>These need the internet. Close this and open it again once you’re online.</p>;
  return <p className={styles.licences}>{text}</p>;
}
