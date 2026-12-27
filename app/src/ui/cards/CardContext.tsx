import { createContext, useContext } from 'react';
import type { Facet } from '../../domain/facets';
import type { CardField, Plan } from '../../domain/types';

/** What every card needs to draw itself, wherever it is. */
export interface CardSettings {
  readonly plan: Plan;
  readonly facets: readonly Facet[];
  readonly colourFacet: Facet;
  readonly cardFields: readonly CardField[];
  /** Whether cards say their day even with dates turned off, as a column holds more than one. */
  readonly showDays: boolean;
  /** Items whose sub-items are unfolded. */
  readonly unfoldedIds: ReadonlySet<string>;
  readonly onToggleFold: (itemId: string) => void;
  readonly onOpen: (itemId: string) => void;
}

export const CardContext = createContext<CardSettings | null>(null);

export function useCardSettings(): CardSettings {
  const settings = useContext(CardContext);
  if (!settings) throw new Error('CardContext is missing');
  return settings;
}
