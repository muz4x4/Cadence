import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { type Collection, findLive } from '../../domain/records';
import { archive, countUses, type RecordRef, remove } from '../../domain/removal';
import { useCanEdit, usePlan, useRun } from '../../state/PlanContext';
import controls from './controls.module.css';
import { Dialog } from './Dialog';

interface RemoveButtonProps {
  target: RecordRef;
  name: string;
  /** Called once it has been archived or deleted. */
  onRemoved?: () => void;
  /** What the button says. Without it, it shows a bin. */
  text?: string;
}

/**
 * Takes something away, first saying what uses it and asking whether to archive or delete it. What is
 * archived already can only be deleted.
 */
export function RemoveButton({ target, name, onRemoved, text }: RemoveButtonProps) {
  const run = useRun();
  const isArchived = findLive(usePlan(), target.collection, target.id)?.archived === true;
  const verb = isArchived ? 'Delete' : 'Remove';
  const [isAsking, setIsAsking] = useState(false);
  const canEdit = useCanEdit();
  if (!canEdit) return null;

  const finish = (action: typeof archive) => {
    run((plan) => action(plan, target));
    setIsAsking(false);
    onRemoved?.();
  };

  return (
    <>
      <button
        type="button"
        className={text ? controls.danger : controls.iconButton}
        aria-label={`${text ?? verb} ${name}`}
        onClick={() => setIsAsking(true)}
      >
        {text ?? <Trash2 size={15} />}
      </button>
      {isAsking && (
        <Dialog title={`${verb} ${name}?`} onClose={() => setIsAsking(false)}>
          <Consequences target={target} isArchived={isArchived} />
          <footer className={controls.footer}>
            <button type="button" className={controls.button} onClick={() => setIsAsking(false)}>
              Cancel
            </button>
            <button type="button" className={controls.danger} onClick={() => finish(remove)}>
              Delete
            </button>
            {!isArchived && (
              <button type="button" className={controls.primary} onClick={() => finish(archive)}>
                Archive
              </button>
            )}
          </footer>
        </Dialog>
      )}
    </>
  );
}

/** What deleting each kind of record does to whatever uses it. */
const DELETING: Record<Collection, string> = {
  groups: 'Delete removes the group and its labels. The items stay, without those labels.',
  labels: 'Delete takes it off any items that use it. They stay the same otherwise.',
  projects: 'Delete takes it off any items that use it. They stay the same otherwise.',
  views: 'Delete removes only the view. Your items aren’t affected.',
  items: 'Delete removes it, along with its sub-items.',
};

function Consequences({ target, isArchived }: { target: RecordRef; isArchived: boolean }) {
  const uses = countUses(usePlan(), target);
  const { collection } = target;
  const thing = collection === 'items' ? 'sub-item' : 'item';
  const count = `${uses} ${thing}${uses === 1 ? '' : 's'}`;
  return (
    <>
      {collection !== 'views' && (
        <p>
          <strong>{collection === 'items' ? `It holds ${count}.` : `Used on ${count}.`}</strong>
        </p>
      )}
      {!isArchived && <p>Archive puts it away. You can bring it back, just as it was, from Settings.</p>}
      <p>{DELETING[collection]}</p>
    </>
  );
}
