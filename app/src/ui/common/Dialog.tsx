import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import controls from './controls.module.css';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  /** The close button and Esc. */
  onClose: () => void;
  /** Tapping outside. Defaults to closing. */
  onTapOutside?: () => void;
  children: ReactNode;
}

export function Dialog({ title, onClose, onTapOutside = onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    // Only the backdrop reports the dialog itself as the target: the content covers the rest.
    const tapOutside = (event: MouseEvent) => event.target === dialog && onTapOutside();
    dialog?.addEventListener('mousedown', tapOutside);
    return () => dialog?.removeEventListener('mousedown', tapOutside);
  }, [onTapOutside]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={styles.content}>
        <header className={styles.header}>
          <h2>{title}</h2>
          <button type="button" className={controls.iconButton} aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
