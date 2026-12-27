import { describe, expect, it } from 'vitest';
import { columnOf } from '../domain/columns';
import { listFacets } from '../domain/facets';
import { buildRows, inboxItems } from '../domain/grid';
import { problemWith } from '../domain/itemActions';
import { liveRecords } from '../domain/records';
import { defaultView } from '../domain/views';
import { samplePlan } from './samplePlan';

// A Monday, a Thursday, a Sunday and a leap day.
describe.each(['2026-12-21', '2027-02-11', '2026-12-27', '2028-02-29'])('the sample plan on %s', (today) => {
  const plan = samplePlan(today);
  const items = liveRecords(plan, 'items');

  it('holds only items that could be saved, pointing at things that exist', () => {
    for (const item of items) {
      expect(problemWith(item), item.title).toBeNull();
      expect(item.labelIds.every((id) => plan.labels[id])).toBe(true);
      expect(item.projectIds.every((id) => plan.projects[id])).toBe(true);
      if (item.parentId) expect(plan.items[item.parentId]?.parentId).toBeNull();
    }
    expect(items.length).toBeLessThanOrEqual(300);
  });

  it('gives every label, project, group and view an id of its own', () => {
    const ids = [plan.groups, plan.labels, plan.projects, plan.views].flatMap((table) => Object.keys(table));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('saves views that point at things that exist', () => {
    const known = { ...plan.labels, ...plan.projects };
    for (const { settings } of liveRecords(plan, 'views')) {
      expect(settings.filterIds.every((id) => known[id])).toBe(true);
      expect(plan.groups).toHaveProperty([settings.rowsBy]);
      expect(plan.groups).toHaveProperty([settings.colourBy]);
    }
  });

  it('has a Carols at every campus, each on its own date', () => {
    const campuses = listFacets(plan)[0]?.options ?? [];
    const carols = items.filter((item) => item.type === 'event' && item.title.startsWith('Carols'));
    expect(carols.map((item) => item.labelIds[0]).sort()).toEqual(campuses.map(({ id }) => id).sort());
    expect(new Set(carols.map((item) => item.date)).size).toBe(campuses.length);
  });

  it('fills this week without crowding it, and leaves ideas in the inbox', () => {
    const week = columnOf(today, 'week');
    const rows = buildRows(plan, defaultView(plan), { first: week, last: week });
    for (const { option, cells } of rows.filter((row) => row.option)) {
      const cards = cells.get(week)?.length ?? 0;
      expect(cards, option?.name).toBeGreaterThanOrEqual(2);
      expect(cards, option?.name).toBeLessThanOrEqual(5);
    }
    expect(inboxItems(plan)).toHaveLength(8);
  });
});
