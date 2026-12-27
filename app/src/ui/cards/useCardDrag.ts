import {
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type Modifier,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { getEventCoordinates } from '@dnd-kit/utilities';
import { useMemo, useState } from 'react';
import { listFacets, optionsOf, pickFacet } from '../../domain/facets';
import { inboxItems, itemsInCell, subItemsOf } from '../../domain/grid';
import {
  moveInside,
  moveOnGrid,
  moveToInbox,
  placeOnGrid,
  reorderItem,
  separateRow,
  stretchItem,
} from '../../domain/itemActions';
import { findLive } from '../../domain/records';
import type { Plan, ViewSettings } from '../../domain/types';
import type { PlanChange } from '../../state/planStore';
import { MOUSE_DRAG, TOUCH_DRAG } from '../common/dragStarts';
import type { ToastMessage } from '../common/Toast';
import type { DragState } from './DragContext';
import type { CellRef, DragSource, DropTarget } from './dragTypes';
import { cellAt, GRID_AREA, INBOX_AREA, targetAt } from './dropZones';

interface CardDragOptions {
  plan: Plan;
  settings: ViewSettings;
  run: (change: PlanChange) => Plan;
  showToast: (message: ToastMessage) => void;
  /** Called with an item that has just been given a new place. */
  onPlaced: (plan: Plan, itemId: string) => void;
  /** Called with an item that has just been given a sub-item. */
  onFilled: (itemId: string) => void;
}

const NOT_DRAGGING: DragState = { source: null, target: null };

/** Turns a drag into an action on the plan. */
export function useCardDrag({ plan, settings, run, showToast, onPlaced, onFilled }: CardDragOptions) {
  const [state, setState] = useState(NOT_DRAGGING);
  const sensors = useSensors(useSensor(MouseSensor, MOUSE_DRAG), useSensor(TouchSensor, TOUCH_DRAG));

  const drop = (source: DragSource, target: DropTarget) => {
    const { itemId } = source;
    switch (target.kind) {
      case 'inside':
        run((current) => {
          const moved = moveInside(current, itemId, target.parentId);
          return reorderItem(moved, subItemsOf(moved, target.parentId), itemId, target.beforeId);
        });
        onFilled(target.parentId);
        return;
      case 'inbox':
        if (findLive(plan, 'items', itemId)?.type === 'event') {
          showToast({ text: 'An event needs a date, so it can’t go in the inbox.' });
          return;
        }
        run((current) => {
          const isWaiting = source.kind === 'item' && !source.cell;
          const moved = isWaiting ? current : moveToInbox(current, itemId);
          return reorderItem(moved, inboxItems(moved), itemId, target.beforeId);
        });
        return;
      case 'place in cell':
        run((current) =>
          reorderItem(current, itemsInCell(current, settings, target), itemId, target.beforeId),
        );
        return;
      case 'cell':
        dropInCell(source, target);
    }
  };

  const dropInCell = (source: DragSource, target: CellRef) => {
    const { scale, rowsBy } = settings;
    const { itemId } = source;
    if (scale === 'year') return;
    if (source.kind === 'edge') {
      const columns = target.column - source.cell.column;
      const next = run((current) => stretchItem(current, { itemId, edge: source.edge, columns, scale }));
      offerToSeparate(next, itemId, source.cell);
      return;
    }
    const cell = source.kind === 'item' ? source.cell : null;
    const to = { itemId, rowsBy, scale, toRow: target.rowId, toColumn: target.column };
    const next = run((current) =>
      cell
        ? moveOnGrid(current, { ...to, fromRow: cell.rowId, fromColumn: cell.column })
        : placeOnGrid(current, to),
    );
    onPlaced(next, itemId);
    if (cell) offerToSeparate(next, itemId, target);
  };

  /** A shared item changes for every row it's in. Offers to change just the one she dragged. */
  const offerToSeparate = (next: Plan, itemId: string, { rowId }: CellRef) => {
    const { rowsBy, filterIds } = settings;
    const old = findLive(plan, 'items', itemId);
    const moved = findLive(next, 'items', itemId);
    if (!old || !moved || (old.date === moved.date && old.endDate === moved.endDate)) return;
    const rows = optionsOf(moved, pickFacet(listFacets(next, filterIds), rowsBy));
    const row = rows.find((option) => option.id === rowId);
    if (!row || rows.length < 2) return;
    showToast({
      text: `Changed for ${rows.map((option) => option.name).join(', ')}.`,
      action: {
        // Once anything else has changed, there is no telling what 'just this one' would mean.
        lastsUntilAfter: next,
        label: `Just ${row.name}?`,
        run: () => run((current) => separateRow(current, plan, { itemId, rowsBy, rowId: row.id })),
      },
    });
  };

  const contextProps = {
    sensors,
    collisionDetection: findTarget,
    // Gentler than the default, which runs through months in a second.
    autoScroll: AUTO_SCROLL,
    onDragStart: ({ active, activatorEvent }: DragStartEvent) =>
      setState({ source: heldAt(sourceOf(active), activatorEvent), target: null }),
    onDragMove: ({ collisions }: DragMoveEvent) => {
      const target = targetIn(collisions);
      setState((now) => (isSame(now.target, target) ? now : { ...now, target }));
    },
    onDragCancel: () => setState(NOT_DRAGGING),
    onDragEnd: ({ collisions }: DragEndEvent) => {
      setState(NOT_DRAGGING);
      const target = targetIn(collisions);
      // The source is read from state because its card may have scrolled out of the grid by now.
      if (state.source && target) drop(state.source, target);
    },
  };
  return { state, contextProps };
}

const AUTO_SCROLL = { acceleration: 3 };

const sourceOf = (active: DragStartEvent['active']) => active.data.current as DragSource;

/** The drag library asks this on every move. The answer travels in the collision's data. */
const findTarget: CollisionDetection = ({ active, pointerCoordinates }) => {
  const target = pointerCoordinates && targetAt(pointerCoordinates, sourceOf(active));
  if (!target) return [];
  return [{ id: target.kind === 'inbox' ? INBOX_AREA : GRID_AREA, data: { target } }];
};

const targetIn = (collisions: DragEndEvent['collisions']): DropTarget | null =>
  collisions?.[0]?.data?.target ?? null;

const isSame = (a: DropTarget | null, b: DropTarget | null) => JSON.stringify(a) === JSON.stringify(b);

/** A bar covers several columns, and moves by how far she drags it from the one she took hold of. */
function heldAt(source: DragSource, event: Event): DragSource {
  const point = getEventCoordinates(event);
  if (source.kind !== 'item' || !source.isBar || !point) return source;
  return { ...source, cell: cellAt(point) ?? source.cell };
}

/** Draws a dragged bar as a card under the pointer, since the bar may start far off the screen. */
const HOLD_AT_X = 40;
const bringUnderPointer: Modifier = ({ transform, activatorEvent, activeNodeRect }) => {
  const point = activatorEvent && getEventCoordinates(activatorEvent);
  if (!point || !activeNodeRect) return transform;
  return { ...transform, x: transform.x + point.x - activeNodeRect.left - HOLD_AT_X };
};

/** How the card under the pointer is drawn. */
export function useOverlayProps({ source }: DragState, columnWidth: number) {
  const isBar = source?.kind === 'item' && source.isBar;
  return useMemo(
    () => (isBar ? { modifiers: [bringUnderPointer], style: { width: columnWidth, height: 'auto' } } : {}),
    [isBar, columnWidth],
  );
}
