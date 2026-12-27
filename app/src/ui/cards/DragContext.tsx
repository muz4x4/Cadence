import { createContext, useContext } from 'react';
import type { DragSource, DropTarget } from './dragTypes';

/** The drag that is under way, if any. */
export interface DragState {
  readonly source: DragSource | null;
  readonly target: DropTarget | null;
}

export const DragContext = createContext<DragState>({ source: null, target: null });

export const useDragState = (): DragState => useContext(DragContext);
