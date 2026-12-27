import { Check } from 'lucide-react';
import { COLOUR_IDS, type ColourId } from '../../domain/colours';
import styles from './ColourPicker.module.css';

export function ColourPicker({ value, onPick }: { value: ColourId; onPick: (colour: ColourId) => void }) {
  return (
    <div className={styles.swatches}>
      {COLOUR_IDS.map((colour) => (
        <button
          key={colour}
          type="button"
          className={styles.swatch}
          data-colour={colour}
          aria-label={colour}
          aria-pressed={colour === value}
          onClick={() => onPick(colour)}
        >
          {colour === value && <Check size={14} strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}
