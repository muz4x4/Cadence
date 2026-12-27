import { RefreshCw } from 'lucide-react';
import { useSaveFailed } from '../../state/PlanContext';
import { useUpdateCheck } from './useUpdateCheck';
import styles from './VersionButton.module.css';

/** Shows this version, looks for a newer one, and loads it when she presses again. */
export function VersionButton() {
  const { newVersion, answer, check } = useUpdateCheck();
  // Loading the page again would lose anything that couldn't be saved.
  const saveFailed = useSaveFailed();
  if (newVersion) {
    return (
      <button
        type="button"
        className={styles.button}
        data-ready
        disabled={saveFailed}
        onClick={() => window.location.reload()}
      >
        <RefreshCw size={14} />
        Update to v{newVersion}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={styles.button}
      data-busy={answer === 'Checking…'}
      aria-live="polite"
      onClick={check}
    >
      <RefreshCw size={14} />v{__APP_VERSION__} · {answer ?? 'Check for update'}
    </button>
  );
}
