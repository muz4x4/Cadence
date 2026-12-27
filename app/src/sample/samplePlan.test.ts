import { describe, expect, it } from 'vitest';
import { columnOf } from '../domain/columns';
import { buildTiles } from '../domain/dashboard';
import { listFacets } from '../domain/facets';
import { buildRows, columnsOf, inboxItems } from '../domain/grid';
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

  it('has an open day at every campus, each on its own date', () => {
    const campuses = listFacets(plan)[0]?.options ?? [];
    const openDays = items.filter((item) => item.type === 'event' && item.title.startsWith('Open day'));
    expect(openDays.map((item) => item.labelIds[0]).sort()).toEqual(campuses.map(({ id }) => id).sort());
    expect(new Set(openDays.map((item) => item.date)).size).toBe(campuses.length);
  });

  it('fills this week without crowding it, and leaves ideas in the inbox', () => {
    const week = columnOf(today, 'week');
    const rows = buildRows(plan, defaultView(plan), { first: week, last: week });
    for (const { option, bars, cells } of rows.filter((row) => row.option)) {
      const cards = (cells.get(week)?.length ?? 0) + bars.length;
      expect(cards, option?.name).toBeGreaterThanOrEqual(2);
      expect(cards, option?.name).toBeLessThanOrEqual(5);
    }
    expect(inboxItems(plan)).toHaveLength(8);
  });

  it('has items that run across days, weeks and months', () => {
    for (const scale of ['day', 'week', 'month'] as const) {
      const crossing = items.filter((item) => {
        const columns = columnsOf(item, scale);
        return columns && columns.last > columns.first;
      });
      expect(crossing.length, scale).toBeGreaterThanOrEqual(2);
    }
  });

  it('gives the campus dashboard late, urgent and high priority items, unevenly spread', () => {
    const tiles = buildTiles(plan, plan.labels['sample-label-west']?.groupId ?? '', today);
    expect(tiles[0]).toMatchObject({ label: { name: 'West' } });
    expect(tiles[0]?.lateCount).toBeGreaterThan(0);
    expect(tiles.some(({ urgentCount }) => urgentCount > 0)).toBe(true);
    expect(tiles.some(({ pressing }) => pressing.some(({ isHigh }) => isHigh))).toBe(true);
    expect(tiles.some(({ withoutStatusCount }) => withoutStatusCount > 0)).toBe(true);
    expect(tiles.at(-1)).toMatchObject({ lateCount: 0, urgentCount: 0 });
  });
});
