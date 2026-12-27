import { X } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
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

  // A layout effect, so that it closes while still on the page and hands the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Both ends of the tap must be outside: she may drag out of a box while selecting its text.
    let pressedOutside = false;
    const onPress = (event: MouseEvent) => {
      pressedOutside = isOutside(dialog, event);
    };
    const onClick = (event: MouseEvent) => {
      if (!pressedOutside || !isOutside(dialog, event)) return;
      leaveBox();
      onTapOutside();
    };
    dialog.addEventListener('mousedown', onPress);
    dialog.addEventListener('click', onClick);
    return () => {
      dialog.removeEventListener('mousedown', onPress);
      dialog.removeEventListener('click', onClick);
    };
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
          <button
            type="button"
            className={controls.iconButton}
            aria-label="Close"
            onClick={() => {
              leaveBox();
              onClose();
            }}
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Boxes that save when she leaves them do so now. iPhones don't always leave a box on a tap elsewhere. */
function leaveBox() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function isOutside(dialog: HTMLElement, { target, clientX, clientY }: MouseEvent): boolean {
  if (target !== dialog) return false;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return clientX < left || clientX > right || clientY < top || clientY > bottom;
}
