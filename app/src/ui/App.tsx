import { DndContext, DragOverlay } from '@dnd-kit/core';
import { useCallback, useMemo, useRef, useState } from 'react';
import { listFacets, pickFacet, type RowId, withOptions } from '../domain/facets';
import { defaultsFor, inboxItems, isShown } from '../domain/grid';
import { addItem, BLANK_ITEM, type ItemFields } from '../domain/itemActions';
import { addView } from '../domain/listActions';
import { activeRecords, findLive, newId, replacePlan, updateRecord } from '../domain/records';
import type { ItemType, Plan } from '../domain/types';
import { samplePlan } from '../sample/samplePlan';
import { useCanEdit, useHistory, usePlan, useRun, useSaveFailed } from '../state/PlanContext';
import { useSyncServices } from '../state/SyncContext';
import { useViewState } from '../state/useViewState';
import { openSharedPlan } from '../sync/services';
import { AddButton } from './AddButton';
import styles from './App.module.css';
import { CardFace } from './cards/Card';
import { CardContext, type CardSettings } from './cards/CardContext';
import { DragContext } from './cards/DragContext';
import { useCardDrag, useOverlayProps } from './cards/useCardDrag';
import { Toast, type ToastMessage } from './common/Toast';
import { Dashboard } from './dashboard/Dashboard';
import { type ItemDraft, ItemEditor } from './editors/ItemEditor';
import { ProjectEditor } from './editors/ProjectEditor';
import { Grid } from './grid/Grid';
import { Toolbar } from './grid/Toolbar';
import { useColumns } from './grid/useColumns';
import { SettingsDialog } from './settings/SettingsDialog';
import { FilterBar } from './sidebars/FilterBar';
import { InboxPanel } from './sidebars/InboxPanel';
import { Menu } from './sidebars/Menu';
import { PlanBanner } from './sync/PlanBanner';
import { useToday } from './useToday';
import { useUndoKeys } from './useUndoKeys';

type Editing =
  | { readonly kind: 'new item'; readonly draft: ItemDraft }
  | { readonly kind: 'item' | 'project'; readonly id: string }
  | { readonly kind: 'settings'; readonly atPlan: boolean };

export function App() {
  const plan = usePlan();
  const run = useRun();
  const { undo } = useHistory();
  const canEdit = useCanEdit();
  const { backups } = useSyncServices();
  const saveFailed = useSaveFailed();
  const today = useToday();
  const view = useViewState(plan);
  const { settings, openPanels } = view;
  // The view that was opened may have been removed since.
  const viewId = activeRecords(plan, 'views').find(({ id }) => id === view.viewId)?.id ?? null;

  const [editing, setEditing] = useState<Editing | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  /** The group whose dashboard covers the grid, if any. */
  const [dashboardId, setDashboardId] = useState<string | null>(null);
  const [unfoldedIds, setUnfoldedIds] = useState<ReadonlySet<string>>(new Set());
  /** The sidebars' open sections. All are closed when the app opens. */
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(new Set());
  const closeEditor = useCallback(() => setEditing(null), []);
  const closeToast = useCallback(() => setToast(null), []);

  const facets = useMemo(() => listFacets(plan, settings.filterIds), [plan, settings.filterIds]);
  const rowFacet = pickFacet(facets, settings.rowsBy);
  const colourFacet = pickFacet(facets, settings.colourBy);

  const dashboardGroup = dashboardId ? facets.find((facet) => facet.id === dashboardId) : undefined;

  const openSettings = () => setEditing({ kind: 'settings', atPlan: false });
  const openPlanAndDrive = () => setEditing({ kind: 'settings', atPlan: true });
  const toggleFold = (id: string) => setOpenFolds((ids) => toggled(ids, id));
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

  /** Swaps the whole plan for another, on every device. */
  const replaceEverything = (target: Plan) => {
    const replaced = run((current) => replacePlan(current, target));
    setToast({
      text: 'Everything has been replaced.',
      action: { label: 'Undo', lastsUntilAfter: replaced, run: undo },
    });
  };

  /** Backs up what is there first, and asks again if that can't be done. */
  const backUpAndReplace = async (target: Plan) => {
    try {
      await backups.onDevice?.takeBeforeReplacing(plan);
      replaceEverything(target);
    } catch (error) {
      console.warn(error);
      setToast({
        text: 'Nothing has changed, because the plan here couldn’t be backed up first.',
        action: { label: 'Replace anyway', lastsUntilAfter: plan, run: () => replaceEverything(target) },
      });
    }
  };

  const showSharedPlan = async () => {
    // Google's window would be stuck behind the settings.
    closeEditor();
    try {
      await openSharedPlan();
    } catch (error) {
      console.warn(error);
      setToast({
        text: 'That plan couldn’t be opened. Check that you’re online and that it’s a Cadence plan.',
      });
    }
  };

  const drag = useCardDrag({
    plan,
    settings,
    run,
    showToast: setToast,
    onPlaced: explainIfHidden,
    // So that she sees where her sub-item went.
    onFilled: (id) => setUnfoldedIds((ids) => new Set(ids).add(id)),
  });
  const { source } = drag.state;
  const isDragging = source !== null;
  // Stretching an item doesn't move it, so nothing follows the pointer.
  const carried = source && source.kind !== 'edge' && findLive(plan, 'items', source.itemId);

  const scroller = useRef<HTMLDivElement | null>(null);
  const columns = useColumns(scroller, settings.scale, today);
  const overlayProps = useOverlayProps(drag.state, columns.width);

  // While an item is open, its own form holds changes that undo can't see.
  const isEditingItem = editing?.kind === 'item' || editing?.kind === 'new item';
  useUndoKeys(!isEditingItem && !isDragging);

  /** Goes to the grid, showing whatever `choose` picks. */
  const showInGrid = (choose: () => void) => {
    choose();
    setDashboardId(null);
    view.uncoverGrid();
  };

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
    run((current) => addView(current, id, name, settings));
    view.openView({ id, settings });
  };

  const cardSettings: CardSettings = useMemo(
    () => ({
      plan,
      facets,
      colourFacet,
      cardFields: settings.cardFields,
      showDays: settings.scale !== 'day',
      unfoldedIds,
      onToggleFold: (id) => setUnfoldedIds((ids) => toggled(ids, id)),
      onOpen: openItem,
    }),
    [plan, facets, colourFacet, settings.cardFields, settings.scale, unfoldedIds, openItem],
  );

  return (
    <CardContext value={cardSettings}>
      <DragContext value={drag.state}>
        <DndContext {...drag.contextProps}>
          <div className={styles.screen}>
            <PlanBanner onChoosePlan={openPlanAndDrive} />
            <div className={styles.app} data-dragging={isDragging}>
              {openPanels.includes('menu') && (
                <Menu
                  settings={settings}
                  viewId={viewId}
                  dashboardGroupId={dashboardGroup?.id ?? null}
                  openFolds={openFolds}
                  onToggleFold={toggleFold}
                  onOpenView={(saved) => showInGrid(() => view.openView(saved))}
                  onShowAll={() => showInGrid(() => view.showOnly([]))}
                  onShowProject={(id) => showInGrid(() => view.showOnly([id]))}
                  onOpenDashboard={(id) => {
                    setDashboardId(id);
                    view.uncoverGrid();
                  }}
                  onEditProject={(id) => setEditing({ kind: 'project', id })}
                  onOpenSettings={openSettings}
                  onClose={() => view.togglePanel('menu')}
                />
              )}
              {openPanels.includes('filters') && (
                <FilterBar
                  settings={settings}
                  facets={facets}
                  viewId={viewId}
                  openFolds={openFolds}
                  onToggleFold={toggleFold}
                  onChange={(changes) => {
                    setDashboardId(null);
                    view.changeSettings(changes);
                  }}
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
                <div className={styles.grid} inert={dashboardGroup !== undefined}>
                  <Toolbar
                    settings={settings}
                    facets={facets}
                    firstDate={columns.firstDate}
                    today={today}
                    openPanels={openPanels}
                    inboxCount={inboxItems(plan).length}
                    onChange={view.changeSettings}
                    onGoToDate={columns.scrollToDate}
                    onOpenPanel={view.togglePanel}
                    onOpenPlanAndDrive={openPlanAndDrive}
                  />
                  <Grid
                    plan={plan}
                    settings={settings}
                    today={today}
                    facets={facets}
                    rowFacet={rowFacet}
                    colourFacet={colourFacet}
                    scroller={scroller}
                    columns={columns}
                    onChange={view.changeSettings}
                    onAdd={addToRow}
                    onOpenItem={openItem}
                    onOpenYear={(date) => {
                      columns.scrollToDate(date);
                      view.changeSettings({ scale: 'month' });
                    }}
                  />
                </div>
                {canEdit && !isDragging && !dashboardGroup && <AddButton onAdd={startNew} />}
                {dashboardGroup && (
                  <div className={styles.dashboard}>
                    <Dashboard
                      groupId={dashboardGroup.id}
                      today={today}
                      openPanels={openPanels}
                      onOpenPanel={view.togglePanel}
                      onPickLabel={(id) => showInGrid(() => view.showOnly([id]))}
                      onOpenSettings={openSettings}
                      onClose={() => setDashboardId(null)}
                    />
                  </div>
                )}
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
          </div>

          <DragOverlay className={styles.overlay} dropAnimation={null} {...overlayProps}>
            {carried && <CardFace item={carried} idPrefix="overlay" />}
          </DragOverlay>
        </DndContext>
      </DragContext>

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
      {editing?.kind === 'project' && <ProjectEditor projectId={editing.id} onClose={closeEditor} />}
      {editing?.kind === 'settings' && (
        <SettingsDialog
          startsAtPlan={editing.atPlan}
          onReset={() => backUpAndReplace(samplePlan(today))}
          onRestore={(backup) => {
            closeEditor();
            backUpAndReplace(backup);
          }}
          onOpenShared={showSharedPlan}
          onClose={closeEditor}
        />
      )}
      {toast && (toast.action?.lastsUntilAfter ?? plan) === plan && (
        <Toast message={toast} onClose={closeToast} />
      )}
    </CardContext>
  );
}

function toggled(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids);
  if (!next.delete(id)) next.add(id);
  return next;
}
