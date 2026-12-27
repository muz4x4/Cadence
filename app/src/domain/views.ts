import { byOrder } from './order';
import { activeRecords, findLive } from './records';
import type { Plan, ViewSettings } from './types';

export function defaultView(plan: Plan): ViewSettings {
  const groups = activeRecords(plan, 'groups').sort(byOrder);
  const [rowsBy = '', colourBy = rowsBy] = groups.map((group) => group.id);
  return { scale: 'week', rowsBy, colourBy, filterIds: [], cardFields: ['date'] };
}

/** Unticks labels and projects that have been deleted since. */
export function withoutDeleted(plan: Plan, settings: ViewSettings): ViewSettings {
  const filterIds = settings.filterIds.filter(
    (id) => findLive(plan, 'labels', id) ?? findLive(plan, 'projects', id),
  );
  return filterIds.length === settings.filterIds.length ? settings : { ...settings, filterIds };
}

/** Whether two views look the same. The order things were ticked in doesn't count. */
export function sameSettings(a: ViewSettings, b: ViewSettings): boolean {
  const key = ({ scale, rowsBy, colourBy, filterIds, cardFields }: ViewSettings) =>
    JSON.stringify([scale, rowsBy, colourBy, [...filterIds].sort(), [...cardFields].sort()]);
  return key(a) === key(b);
}
