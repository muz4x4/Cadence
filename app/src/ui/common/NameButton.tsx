import { type ReactNode, useCallback, useState } from 'react';
import { useCanEdit } from '../../state/PlanContext';
import { QuickAdd } from '../common/QuickAdd';

interface NameButtonProps {
  className: string | undefined;
  /** What the box asks for once the button is pressed. */
  prompt: string;
  onAdd: (name: string) => void;
  children: ReactNode;
}

/** A button that turns into a box for one name, then back again. */
export function NameButton({ className, prompt, onAdd, children }: NameButtonProps) {
  const [isNaming, setIsNaming] = useState(false);
  const stopNaming = useCallback(() => setIsNaming(false), []);

  const canEdit = useCanEdit();
  if (!canEdit) return null;

  if (isNaming) {
    return (
      <QuickAdd
        label={prompt}
        onAdd={(name) => {
          stopNaming();
          onAdd(name);
        }}
        onDone={stopNaming}
      />
    );
  }
  return (
    <button type="button" className={className} onClick={() => setIsNaming(true)}>
      {children}
    </button>
  );
}
