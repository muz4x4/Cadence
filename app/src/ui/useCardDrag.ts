import {
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useState } from 'react';
import { listFacets, optionsOf, pickFacet } from '../domain/facets';
import { moveOnGrid, moveToInbox, placeOnGrid, separateRow, setParent } from '../domain/itemActions';
import { findLive } from '../domain/records';
import type { Item, Plan, ViewSettings } from '../domain/types';
import type { PlanChange } from '../state/planStore';
import type { DragSource, DropTarget } from './cards/dragTypes';
import type { ToastMessage } from './common/Toast';
import { ROW_HEADING_WIDTH } from './grid/Grid';

interface CardDragOptions {
  plan: Plan;
  settings: ViewSettings;
  run: (change: PlanChange) => void;
  showToast: (message: ToastMessage) => void;
  /** Called with an item that has just been given a new place. */
  onPlaced: (item: Item) => void;
}

/** Turns a drag into an action on the plan. */
export function useCardDrag({ plan, settings, run, showToast, onPlaced }: CardDragOptions) {
  const [source, setSource] = useState<DragSource | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // A short hold, so that a swipe still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  const drop = ({ itemId, cell }: DragSource, target: DropTarget) => {
    const item = findLive(plan, 'items', itemId);
    if (!item) return;

    if (target.kind === 'card') {
      run((current) => setParent(current, itemId, target.itemId));
      return;
    }
    if (target.kind === 'inbox') {
      if (item.type === 'event') showToast({ text: 'An event needs a date, so it can’t go in the inbox.' });
      else run((current) => moveToInbox(setParent(current, itemId, null), itemId));
      return;
    }

    const { scale, rowsBy } = settings;
    if (target.kind !== 'cell' || scale === 'year') return;
    const to = { itemId, rowsBy, scale, toRow: target.rowId, toColumn: target.column };
    const next = cell
      ? moveOnGrid(plan, { ...to, fromRow: cell.rowId, fromColumn: cell.column })
      : placeOnGrid(plan, to);
    run(() => next);

    const moved = findLive(next, 'items', itemId);
    if (!moved) return;
    onPlaced(moved);

    // A shared item moves for every row it's in. Offer to move just the one she dragged.
    const oldDate = item.date;
    const rows = optionsOf(moved, pickFacet(listFacets(next), rowsBy));
    const row = rows.find((option) => option.id === target.rowId);
    if (cell && row && rows.length > 1 && oldDate && oldDate !== moved.date) {
      showToast({
        text: `Moved for ${rows.map((option) => option.name).join(', ')}.`,
        action: {
          label: `Just ${row.name}?`,
          run: () => run((current) => separateRow(current, { itemId, rowsBy, rowId: row.id, oldDate })),
        },
      });
    }
  };

  return {
    source,
    contextProps: {
      sensors,
      collisionDetection: findTarget,
      // Gentler than the default, which runs through months in a second.
      autoScroll: { acceleration: 3 },
      onDragStart: ({ active }: DragStartEvent) => setSource(active.data.current as DragSource),
      onDragCancel: () => setSource(null),
      onDragEnd: ({ over }: DragEndEvent) => {
        setSource(null);
        // The source is read from state because its card may have scrolled out of the grid by now.
        const target = over?.data.current as DropTarget | undefined;
        if (source && target) drop(source, target);
      },
    },
  };
}

/** What is under the pointer: the inbox first, then for sub-items a card, then a cell in view. */
const findTarget: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const targetOf = (id: string | number) =>
    args.droppableContainers.find((container) => container.id === id)?.data.current as DropTarget | undefined;
  const first = (kind: DropTarget['kind']) =>
    hits.filter((hit) => targetOf(hit.id)?.kind === kind).slice(0, 1);

  const inbox = first('inbox');
  if (inbox.length) return inbox;

  // Cells carry on under the sidebars and row names, where she can't see them.
  const [area] = first('gridArea');
  const areaRect = area && args.droppableRects.get(area.id);
  const pointer = args.pointerCoordinates;
  if (!areaRect || !pointer || pointer.x < areaRect.left + ROW_HEADING_WIDTH) return [];

  const isSubItem = (args.active.data.current as DragSource | undefined)?.isSubItem;
  const card = isSubItem ? first('card') : [];
  return card.length ? card : first('cell');
};
