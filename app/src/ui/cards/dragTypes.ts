import type { RowId } from '../../domain/facets';

export interface CellRef {
  readonly rowId: RowId;
  readonly column: number;
}

/** What is being dragged. */
export type DragSource =
  | {
      readonly kind: 'item';
      readonly itemId: string;
      /** The cell she took hold of it in. Inbox cards have none. */
      readonly cell: CellRef | null;
      readonly isBar: boolean;
    }
  | { readonly kind: 'sub-item'; readonly itemId: string }
  | {
      readonly kind: 'edge';
      readonly itemId: string;
      readonly edge: 'start' | 'end';
      /** The cell that end of the item is in. */
      readonly cell: CellRef;
    };

/** Where it would go. A `beforeId` is the neighbour it would come before, or null for last. */
export type DropTarget =
  | ({ readonly kind: 'cell' } & CellRef)
  | ({ readonly kind: 'place in cell'; readonly beforeId: string | null } & CellRef)
  | { readonly kind: 'inside'; readonly parentId: string; readonly beforeId: string | null }
  | { readonly kind: 'inbox'; readonly beforeId: string | null };

export const isSameCell = (a: CellRef, b: CellRef): boolean => a.rowId === b.rowId && a.column === b.column;
