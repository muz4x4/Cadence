import { useRef } from 'react';
import { useCanEdit } from '../../state/PlanContext';
import controls from './controls.module.css';

interface QuickAddProps {
  label: string;
  onAdd: (text: string) => void;
  /** Called when she has finished adding. Without it, the box always stays. */
  onDone?: () => void;
}

/** Type and press Enter, as many times as she likes. Tapping away keeps what was typed; Esc drops it. */
export function QuickAdd({ label, onAdd, onDone }: QuickAddProps) {
  const ref = useRef<HTMLInputElement>(null);

  const canEdit = useCanEdit();
  if (!canEdit) return null;

  const submit = () => {
    const input = ref.current;
    const text = input?.value.trim();
    if (!input || !text) return false;
    onAdd(text);
    input.value = '';
    return true;
  };

  return (
    <input
      ref={ref}
      className={controls.input}
      aria-label={label}
      placeholder={label}
      enterKeyHint="done"
      // It only appears because she asked to add something.
      // biome-ignore lint/a11y/noAutofocus: the box replaces the button she has just pressed
      autoFocus={Boolean(onDone)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          if (!submit()) onDone?.();
        }
        if (event.key === 'Escape' && onDone) {
          event.preventDefault();
          event.stopPropagation();
          if (ref.current) ref.current.value = '';
          onDone();
        }
      }}
      onBlur={() => {
        submit();
        onDone?.();
      }}
    />
  );
}
