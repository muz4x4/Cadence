import type { ItemType } from '../../domain/types';

/** What each type is called on screen, in the order the plus button offers them. */
export const ITEM_TYPE_NAMES: Record<ItemType, string> = {
  item: 'Item',
  event: 'Event',
  milestone: 'Milestone',
};
