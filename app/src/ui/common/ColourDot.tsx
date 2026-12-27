import type { ColourId } from '../../domain/colours';
import styles from './ColourDot.module.css';

export function ColourDot({ colour }: { colour: ColourId }) {
  return <span className={styles.dot} data-colour={colour} />;
}
