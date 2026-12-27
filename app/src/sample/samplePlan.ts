import type { ColourId } from '../domain/colours';
import { addDays, startOfWeek } from '../domain/dates';
import { addItem, BLANK_ITEM, type ItemFields } from '../domain/itemActions';
import { createRecord, EMPTY_PLAN } from '../domain/records';
import type { IsoDate, Plan, ViewSettings } from '../domain/types';

/** Made-up data for trying the app. This repo is public, so nothing here may come from a real plan. */

const LABELS: Record<string, Record<string, ColourId>> = {
  Campuses: { Mackenzie: 'blue', Ormeau: 'pink', Redlands: 'green', Logan: 'orange', City: 'purple' },
  Channels: {
    Facebook: 'blue',
    Instagram: 'purple',
    'Campus email': 'pink',
    Announcement: 'yellow',
    Website: 'teal',
  },
  Ministries: { Kids: 'orange', Youth: 'lime', Adults: 'sky', Missions: 'brown' },
  Status: { 'To write': 'grey', 'In review': 'yellow', Ready: 'green' },
};

const id = (name: string) => `sample-${name.toLowerCase().replaceAll(' ', '-')}`;

export function samplePlan(today: IsoDate): Plan {
  const monday = startOfWeek(today);
  /** A date by week (0 is this week) and weekday (0 is Monday). */
  const on = (week: number, weekday: number) => addDays(monday, week * 7 + weekday);

  let plan = EMPTY_PLAN;

  for (const [group, labels] of Object.entries(LABELS)) {
    plan = createRecord(plan, 'groups', id(group), { name: group });
    Object.entries(labels).forEach(([name, colour], order) => {
      plan = createRecord(plan, 'labels', id(name), {
        groupId: id(group),
        name,
        colour,
        order,
        description: '',
      });
    });
  }

  const addProject = (name: string, colour: ColourId, start: IsoDate, end: IsoDate) => {
    plan = createRecord(plan, 'projects', id(name), { name, colour, start, end, archived: false });
  };
  addProject('Carols', 'red', on(-1, 0), on(4, 6));
  addProject('Community appeal', 'teal', on(1, 0), on(8, 6));
  addProject('Church camp', 'green', on(2, 0), on(6, 6));

  let count = 0;
  const add = (title: string, tags: string[], fields: Partial<ItemFields>, projects: string[] = []) => {
    const itemId = `sample-item-${++count}`;
    plan = addItem(plan, itemId, {
      ...BLANK_ITEM,
      ...fields,
      title,
      labelIds: tags.map(id),
      projectIds: projects.map(id),
    });
    return itemId;
  };

  // Carols: one project, with each campus on its own dates.
  for (const [campus, week] of [
    ['Mackenzie', 2],
    ['Ormeau', 3],
  ] as const) {
    add(`${campus} Carols`, [campus], { type: 'event', date: on(week, 5), time: '18:00' }, ['Carols']);
    add('Carols invite', [campus, 'Facebook', 'Ready'], { date: on(week - 2, 3) }, ['Carols']);
    add('Carols reminder', [campus, 'Instagram', 'To write'], { date: on(week - 1, 3) }, ['Carols']);
    add('Carols this weekend', [campus, 'Announcement'], { date: on(week - 1, 6) }, ['Carols']);
  }
  add('Carols flyers to print', [], { type: 'milestone', date: on(1, 4) }, ['Carols']);

  // A weekly email per campus, with its sections as sub-items.
  for (const week of [0, 1, 2, 3]) {
    const email = add('Weekly email', ['Mackenzie', 'Campus email'], { date: on(week, 4) });
    add('Kids program update', ['Mackenzie', 'Kids'], { parentId: email });
    if (week > 1) add('Community appeal section', ['Mackenzie'], { parentId: email }, ['Community appeal']);
    add('Weekly email', ['Ormeau', 'Campus email'], { date: on(week, 4) });
  }

  // One post shared by several campuses, and one item in two projects.
  add('Appeal launch', ['Mackenzie', 'Ormeau', 'Redlands', 'Logan', 'Facebook'], { date: on(2, 1) }, [
    'Community appeal',
  ]);
  add('Camp thank-you and appeal', ['Mackenzie', 'Facebook'], { date: on(6, 1) }, [
    'Community appeal',
    'Church camp',
  ]);
  add(
    'Appeal banner on home page',
    ['City', 'Website'],
    { date: on(1, 0), endDate: on(3, 6), description: 'Swap for the camp banner afterwards.' },
    ['Community appeal'],
  );

  add('Church camp', ['Redlands'], { type: 'event', date: on(4, 4), endDate: on(4, 6), time: '17:00' }, [
    'Church camp',
  ]);
  add('Camp sign-ups open', ['Redlands', 'Instagram', 'In review'], { date: on(1, 2) }, ['Church camp']);
  add('No service this Sunday', ['Redlands', 'Announcement'], { date: on(3, 6) }, ['Church camp']);
  add('Youth night', ['Logan', 'Youth'], { type: 'event', date: on(0, 4), time: '19:00' });
  add('Youth night recap', ['Logan', 'Instagram', 'Youth'], { date: on(1, 0) });
  add('Volunteer story', ['Missions', 'Facebook'], { date: on(1, 2) });
  add('Office closed', [], { type: 'milestone', date: on(5, 0) });

  // Undated ideas, waiting in the inbox.
  add('Baptism stories', ['Instagram'], {});
  add('New family welcome post', [], {});
  add('Photo day', ['City'], {});

  const addView = (name: string, starred: boolean, settings: ViewSettings) => {
    plan = createRecord(plan, 'views', id(name), { name, starred, settings });
  };
  addView('All campuses', true, {
    scale: 'week',
    rowsBy: id('Campuses'),
    colourBy: id('Channels'),
    filterIds: [],
    cardFields: ['date'],
  });
  addView('Carols plan', false, {
    scale: 'week',
    rowsBy: id('Channels'),
    colourBy: id('Campuses'),
    filterIds: [id('Carols')],
    cardFields: ['date', 'labels'],
  });

  return plan;
}
