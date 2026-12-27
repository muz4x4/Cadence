import { useEffect } from 'react';
import { useHistory } from '../state/PlanContext';

/** ⌘Z undoes and ⇧⌘Z redoes, with Ctrl on Windows. While she is typing they stay the text box's own. */
export function useUndoKeys(isEnabled: boolean) {
  const { undo, redo } = useHistory();
  useEffect(() => {
    if (!isEnabled) return;
    const onKey = (event: KeyboardEvent) => {
      const isShortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z';
      if (!isShortcut || isTyping(event.target)) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isEnabled, undo, redo]);
}

/** An empty box has nothing of its own to undo, such as the one left open after adding an item. */
const isTyping = (target: EventTarget | null): boolean =>
  (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) &&
  target.type !== 'checkbox' &&
  target.value !== '';
