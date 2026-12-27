import { DndContext, DragOverlay } from '@dnd-kit/core';
import { useCallback, useMemo, useRef, useState } from 'react';
import { listFacets, pickFacet, type RowId, withOptions } from '../domain/facets';
import { defaultsFor, inboxItems, isShown } from '../domain/grid';
import { addItem, BLANK_ITEM, type ItemFields } from '../domain/itemActions';
import { createRecord, findLive, newId, updateRecord } from '../domain/records';
import type { ItemType, Plan } from '../domain/types';
import { samplePlan } from '../sample/samplePlan';
import { usePlan, useRun, useSaveFailed } from '../state/PlanContext';
import { useViewState } from '../state/useViewState';
import { AddButton } from './AddButton';
import styles from './App.module.css';
import { CardFace } from './cards/Card';
import { CardContext, type CardSettings } from './cards/CardContext';
import { Toast, type ToastMessage } from './common/Toast';
import { GroupEditor } from './editors/GroupEditor';
import { type ItemDraft, ItemEditor } from './editors/ItemEditor';
import { ProjectEditor } from './editors/ProjectEditor';
import { Grid } from './grid/Grid';
import { Toolbar } from './grid/Toolbar';
import { useColumns } from './grid/useColumns';
import { FilterBar } from './sidebars/FilterBar';
import { InboxPanel } from './sidebars/InboxPanel';
import { Menu } from './sidebars/Menu';
import { useCardDrag } from './useCardDrag';
import { useToday } from './useToday';

type Editing =
  | { readonly kind: 'new item'; readonly draft: ItemDraft }
  | { readonly kind: 'item' | 'group' | 'project'; readonly id: string };

export function App() {
  const plan = usePlan();
  const run = useRun();
  const saveFailed = useSaveFailed();
  const today = useToday();
  const view = useViewState(plan);
  const { settings, openPanels } = view;
  // The view that was opened may have been deleted since.
  const viewId = findLive(plan, 'views', view.viewId ?? '')?.id ?? null;

  const [editing, setEditing] = useState<Editing | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [unfoldedIds, setUnfoldedIds] = useState<ReadonlySet<string>>(new Set());
  const closeEditor = useCallback(() => setEditing(null), []);
  const closeToast = useCallback(() => setToast(null), []);

  const facets = useMemo(() => listFacets(plan, settings.filterIds), [plan, settings.filterIds]);
  const rowFacet = pickFacet(facets, settings.rowsBy);
  const colourFacet = pickFacet(facets, settings.colourBy);

  const openItem = useCallback((id: string) => setEditing({ kind: 'item', id }), []);

  const editedItem = editing?.kind === 'item' && findLive(plan, 'items', editing.id);
  const itemDraft =
    editing?.kind === 'new item' ? editing.draft : editedItem && { id: editedItem.id, fields: editedItem };

  /** Says so when something she has just saved isn't on the screen, so it never seems lost. */
  const explainIfHidden = (saved: Plan, itemId: string) => {
    const item = findLive(saved, 'items', itemId);
    if (!item || item.parentId) return;
    if (!item.date) {
      if (!openPanels.includes('inbox')) setToast({ text: 'Saved in the inbox, as it has no date.' });
    } else if (!isShown(saved, settings, itemId)) {
      setToast({ text: 'Saved, but hidden: it doesn’t match this view, or its project is archived.' });
    }
  };

  const drag = useCardDrag({ plan, settings, run, showToast: setToast, onPlaced: explainIfHidden });
  const dragged = drag.source && findLive(plan, 'items', drag.source.itemId);

  const scroller = useRef<HTMLDivElement | null>(null);
  const columns = useColumns(scroller, settings.scale, today);

  const newItem = (fields: Partial<ItemFields>): ItemFields => ({
    ...BLANK_ITEM,
    ...defaultsFor(plan, settings),
    ...fields,
  });

  const addToRow = (title: string, rowId: RowId, date: string) => {
    const fields = withOptions(newItem({ title, date }), rowFacet, rowId ? [rowId] : []);
    run((current) => addItem(current, newId(), fields));
  };

  const startNew = (type: ItemType) =>
    setEditing({
      kind: 'new item',
      draft: { id: null, fields: newItem({ type, date: type === 'item' ? null : today }) },
    });

  const saveView = (name: string) => {
    const id = newId();
    run((current) => createRecord(current, 'views', id, { name, starred: false, settings }));
    view.openView({ id, settings });
  };

  const cardSettings: CardSettings = useMemo(
    () => ({
      plan,
      facets,
      colourFacet,
      cardFields: settings.cardFields,
      unfoldedIds,
      onToggleFold: (id) =>
        setUnfoldedIds((ids) => {
          const next = new Set(ids);
          if (!next.delete(id)) next.add(id);
          return next;
        }),
      onOpen: openItem,
    }),
    [plan, facets, colourFacet, settings.cardFields, unfoldedIds, openItem],
  );

  return (
    <CardContext value={cardSettings}>
      <DndContext {...drag.contextProps}>
        <div className={styles.app} data-dragging={Boolean(drag.source)}>
          {openPanels.includes('menu') && (
            <Menu
              settings={settings}
              viewId={viewId}
              onOpenView={(saved) => {
                view.openView(saved);
                view.uncoverGrid();
              }}
              onShowAll={() => {
                view.showOnly([]);
                view.uncoverGrid();
              }}
              onShowProject={(id) => {
                view.showOnly([id]);
                view.uncoverGrid();
              }}
              onEditGroup={(id) => setEditing({ kind: 'group', id })}
              onEditProject={(id) => setEditing({ kind: 'project', id })}
              onReset={() => run(() => samplePlan(today))}
              onClose={() => view.togglePanel('menu')}
            />
          )}
          {openPanels.includes('filters') && (
            <FilterBar
              settings={settings}
              viewId={viewId}
              onChange={view.changeSettings}
              onSaveView={saveView}
              onUpdateView={() =>
                viewId && run((current) => updateRecord(current, 'views', viewId, { settings }))
              }
              onClose={() => view.togglePanel('filters')}
            />
          )}

          <main className={styles.main}>
            {saveFailed && (
              <p className={styles.warning} role="alert">
                Your last change couldn’t be saved on this device. Keep this page open and tell Muz.
              </p>
            )}
            <Toolbar
              settings={settings}
              facets={facets}
              colourFacet={colourFacet}
              firstDate={columns.firstDate}
              today={today}
              openPanels={openPanels}
              inboxCount={inboxItems(plan).length}
              onChange={view.changeSettings}
              onGoToDate={columns.scrollToDate}
              onOpenPanel={view.togglePanel}
            />
            <Grid
              plan={plan}
              settings={settings}
              today={today}
              facets={facets}
              rowFacet={rowFacet}
              scroller={scroller}
              columns={columns}
              draggedColumn={drag.source?.cell?.column}
              onPickRows={(rowsBy) => view.changeSettings({ rowsBy })}
              onAdd={addToRow}
              onOpenItem={openItem}
              onOpenYear={(date) => {
                columns.scrollToDate(date);
                view.changeSettings({ scale: 'month' });
              }}
            />
            {!drag.source && <AddButton onAdd={startNew} />}
          </main>

          {openPanels.length > 0 && (
            <button
              type="button"
              className={styles.scrim}
              aria-label="Back to the grid"
              onClick={view.uncoverGrid}
            />
          )}
          {openPanels.includes('inbox') && (
            <InboxPanel
              onAdd={(title) => run((current) => addItem(current, newId(), newItem({ title })))}
              onClose={() => view.togglePanel('inbox')}
            />
          )}
        </div>

        <DragOverlay className={styles.overlay} dropAnimation={null}>
          {dragged && <CardFace item={dragged} idPrefix="overlay" />}
        </DragOverlay>
      </DndContext>

      {itemDraft && (
        <ItemEditor
          key={itemDraft.id}
          draft={itemDraft}
          onClose={closeEditor}
          onOpenItem={openItem}
          onSaved={(saved, itemId) => {
            closeEditor();
            explainIfHidden(saved, itemId);
          }}
        />
      )}
      {editing?.kind === 'group' && <GroupEditor groupId={editing.id} onClose={closeEditor} />}
      {editing?.kind === 'project' && <ProjectEditor projectId={editing.id} onClose={closeEditor} />}
      {toast && <Toast message={toast} onClose={closeToast} />}
    </CardContext>
  );
}
