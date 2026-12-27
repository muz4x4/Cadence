import { liveRecords } from './records';
import type { Plan, ViewSettings } from './types';

export function defaultView(plan: Plan): ViewSettings {
  const [rowsBy = '', colourBy = rowsBy] = liveRecords(plan, 'groups').map((group) => group.id);
  return { scale: 'week', rowsBy, colourBy, filterIds: [], cardFields: ['date'] };
}

/** Whether two views look the same. The order things were ticked in doesn't count. */
export function sameSettings(a: ViewSettings, b: ViewSettings): boolean {
  const key = ({ scale, rowsBy, colourBy, filterIds, cardFields }: ViewSettings) =>
    JSON.stringify([scale, rowsBy, colourBy, [...filterIds].sort(), [...cardFields].sort()]);
  return key(a) === key(b);
}
