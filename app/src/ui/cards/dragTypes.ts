import type { RowId } from '../../domain/facets';

/** A card being dragged, and the cell it came from. Inbox cards and sub-items have no cell. */
export interface DragSource {
  readonly itemId: string;
  readonly isSubItem: boolean;
  readonly cell: { readonly rowId: RowId; readonly column: number } | null;
}

export type DropTarget =
  | { readonly kind: 'cell'; readonly rowId: RowId; readonly column: number }
  | { readonly kind: 'card'; readonly itemId: string }
  | { readonly kind: 'inbox' };
