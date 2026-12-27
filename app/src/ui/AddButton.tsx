import { Plus } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import type { ItemType } from '../domain/types';
import styles from './AddButton.module.css';
import { useDismiss } from './common/useDismiss';

const TYPES: readonly { type: ItemType; name: string }[] = [
  { type: 'item', name: 'Item' },
  { type: 'event', name: 'Event' },
  { type: 'milestone', name: 'Milestone' },
];

/** The big plus. */
export function AddButton({ onAdd }: { onAdd: (type: ItemType) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false);
  useDismiss(
    ref,
    isOpen,
    useCallback(() => setOpen(false), []),
  );

  return (
    <div ref={ref} className={styles.wrapper}>
      {isOpen && (
        <div className={styles.menu}>
          {TYPES.map(({ type, name }) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setOpen(false);
                onAdd(type);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className={styles.plus}
        aria-label="Add"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      >
        <Plus size={28} />
      </button>
    </div>
  );
}
