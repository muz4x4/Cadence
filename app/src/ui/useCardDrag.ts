import {
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type DroppableContainer,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useState } from 'react';
import { listFacets, optionsOf, pickFacet } from '../domain/facets';
import { moveOnGrid, moveToInbox, placeOnGrid, separateRow, setParent } from '../domain/itemActions';
import { findLive } from '../domain/records';
import type { Plan, ViewSettings } from '../domain/types';
import type { PlanChange } from '../state/planStore';
import type { DragSource, DropTarget } from './cards/dragTypes';
import type { ToastMessage } from './common/Toast';

interface CardDragOptions {
  plan: Plan;
  settings: ViewSettings;
  run: (change: PlanChange) => Plan;
  showToast: (message: ToastMessage) => void;
  /** Called with an item that has just been given a new place. */
  onPlaced: (plan: Plan, itemId: string) => void;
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
      else run((current) => moveToInbox(current, itemId));
      return;
    }

    const { scale, rowsBy } = settings;
    if (scale === 'year') return;
    const to = { itemId, rowsBy, scale, toRow: target.rowId, toColumn: target.column };
    const next = run((current) =>
      cell
        ? moveOnGrid(current, { ...to, fromRow: cell.rowId, fromColumn: cell.column })
        : placeOnGrid(current, to),
    );

    const moved = findLive(next, 'items', itemId);
    if (!moved) return;
    onPlaced(next, itemId);

    // A shared item moves for every row it's in. Offer to move just the one she dragged.
    const oldDate = item.date;
    const rows = optionsOf(moved, pickFacet(listFacets(next, settings.filterIds), rowsBy));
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

/**
 * The cell, card or inbox she can see under the pointer. Asking the page what is there, rather than
 * comparing positions, rules out cells that have scrolled beneath a heading or a sidebar.
 */
const findTarget: CollisionDetection = ({ active, droppableContainers, pointerCoordinates }) => {
  if (!pointerCoordinates) return [];
  const seen = document.elementFromPoint(pointerCoordinates.x, pointerCoordinates.y);
  const under = droppableContainers.filter((container) => container.node.current?.contains(seen));
  const kindOf = (container: DroppableContainer) => (container.data.current as DropTarget).kind;

  const isSubItem = (active.data.current as DragSource | undefined)?.isSubItem;
  const card = isSubItem && under.find((container) => kindOf(container) === 'card');
  const target = card || under.find((container) => kindOf(container) !== 'card');
  return target ? [{ id: target.id }] : [];
};
