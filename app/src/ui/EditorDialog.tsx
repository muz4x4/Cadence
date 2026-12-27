import { findLive } from '../domain/records';
import type { Plan } from '../domain/types';
import { usePlan } from '../state/PlanContext';
import type { ToastMessage } from './common/Toast';
import { type ItemDraft, ItemEditor } from './editors/ItemEditor';
import { ProjectEditor } from './editors/ProjectEditor';
import { SettingsDialog } from './settings/SettingsDialog';
import { useReplacePlan } from './useReplacePlan';

/** Which window is open over the grid, and what it is about. */
export type Editing =
  | { readonly kind: 'new item'; readonly draft: ItemDraft }
  | { readonly kind: 'item' | 'project'; readonly id: string }
  | { readonly kind: 'settings'; readonly atPlan: boolean };

interface EditorDialogProps {
  editing: Editing;
  onOpenItem: (itemId: string) => void;
  /** Called with an item that has just been saved. */
  onSaved: (plan: Plan, itemId: string) => void;
  showToast: (message: ToastMessage) => void;
  onClose: () => void;
}

/** The window that is open over the grid. */
export function EditorDialog({ editing, onOpenItem, onSaved, showToast, onClose }: EditorDialogProps) {
  const plan = usePlan();
  const { resetToSample, restore, openShared } = useReplacePlan(showToast);

  switch (editing.kind) {
    case 'new item':
    case 'item': {
      const draft = editing.kind === 'new item' ? editing.draft : draftOf(plan, editing.id);
      if (!draft) return null;
      return (
        <ItemEditor
          key={draft.id}
          draft={draft}
          onClose={onClose}
          onOpenItem={onOpenItem}
          onSaved={(saved, itemId) => {
            onClose();
            onSaved(saved, itemId);
          }}
        />
      );
    }
    case 'project':
      return <ProjectEditor projectId={editing.id} onClose={onClose} />;
    case 'settings':
      return (
        <SettingsDialog
          startsAtPlan={editing.atPlan}
          onReset={resetToSample}
          onRestore={(backup) => {
            onClose();
            restore(backup);
          }}
          onOpenShared={() => {
            // Google's window would be stuck behind the settings.
            onClose();
            openShared();
          }}
          onClose={onClose}
        />
      );
  }
}

/** Null if the item has been deleted since, perhaps on another device. */
function draftOf(plan: Plan, id: string): ItemDraft | null {
  const item = findLive(plan, 'items', id);
  return item ? { id, fields: item } : null;
}
