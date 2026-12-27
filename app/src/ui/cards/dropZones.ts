import type { Coordinates } from '@dnd-kit/utilities';
import { type CellRef, type DragSource, type DropTarget, isSameCell } from './dragTypes';

/**
 * Finds what is under the pointer during a drag. Asking the page what she can see there, rather than
 * comparing positions, rules out cells that have scrolled beneath a heading or a sidebar.
 */

/** The two parts of the page that cards can be dropped on. Both scroll when a card nears their edge. */
export const GRID_AREA = 'grid';
export const INBOX_AREA = 'inbox';

type DropZone =
  | ({ readonly kind: 'cell' } & CellRef)
  | { readonly kind: 'card'; readonly itemId: string; readonly canHoldSubItems: boolean }
  | { readonly kind: 'inbox' };

const zones = new WeakMap<Element, DropZone>();

/** A ref that marks an element as somewhere to drop. */
export const dropZone = (zone: DropZone) => (element: Element | null) => {
  if (element) zones.set(element, zone);
};

/** Goes on the elements that hold drop zones. Anything lying over them hides the zones beneath. */
export const DROP_SURFACE = { 'data-drop-surface': true };

/** These mark the cards and sub-items in a list, so that a drop can go between two of them. */
export const cardMark = (itemId: string) => ({ 'data-card': itemId });
export const subItemMark = (itemId: string) => ({ 'data-sub-item': itemId });

export function targetAt(point: Coordinates, source: DragSource): DropTarget | null {
  const found = zonesAt(point);
  const cell = found.cell?.zone;

  if (source.kind === 'edge') return cell ?? null;
  if (source.kind === 'sub-item' && found.card?.zone.canHoldSubItems) {
    const beforeId = neighbourBelow(found.card.element, 'data-sub-item', point.y, source.itemId);
    return { kind: 'inside', parentId: found.card.zone.itemId, beforeId };
  }
  if (found.inbox) {
    const beforeId = neighbourBelow(found.inbox.element, 'data-card', point.y, source.itemId);
    return { kind: 'inbox', beforeId };
  }
  if (!found.cell || !cell) return null;
  const isOwnCell = source.kind === 'item' && source.cell && isSameCell(source.cell, cell);
  if (!isOwnCell || source.isBar) return cell;
  const beforeId = neighbourBelow(found.cell.element, 'data-card', point.y, source.itemId);
  return { ...cell, kind: 'place in cell', beforeId };
}

/** The cell at a point, whatever card or bar lies over it. */
export const cellAt = (point: Coordinates): CellRef | undefined => zonesAt(point).cell?.zone;

type Found = { [K in DropZone['kind']]?: { element: Element; zone: Extract<DropZone, { kind: K }> } };

function zonesAt({ x, y }: Coordinates): Found {
  const surface = document.elementFromPoint(x, y)?.closest('[data-drop-surface]');
  const found: Found = {};
  if (!surface) return found;
  for (const element of document.elementsFromPoint(x, y)) {
    const zone = surface.contains(element) && zones.get(element);
    if (zone && !found[zone.kind]) Object.assign(found, { [zone.kind]: { element, zone } });
  }
  return found;
}

/** The first card or sub-item whose middle is below the pointer. */
function neighbourBelow(list: Element, mark: string, y: number, draggedId: string): string | null {
  for (const element of list.querySelectorAll(`[${mark}]`)) {
    const id = element.getAttribute(mark);
    const { top, height } = element.getBoundingClientRect();
    if (id !== draggedId && y < top + height / 2) return id;
  }
  return null;
}
