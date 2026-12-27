import type { ColourId } from '../domain/colours';
import { addDays, daysBetween, startOfWeek } from '../domain/dates';
import { addItem, BLANK_ITEM, type ItemFields } from '../domain/itemActions';
import { createRecord, EMPTY_PLAN } from '../domain/records';
import type { IsoDate, Plan, ViewSettings } from '../domain/types';

/** Made-up data for trying the app. This repo is public, so nothing here may come from a real plan. */

const CAMPUSES = ['Mackenzie', 'Ormeau', 'Redlands', 'Logan', 'City', 'Online'] as const;
type Campus = (typeof CAMPUSES)[number];

const GROUPS: Record<string, Record<string, ColourId>> = {
  Campuses: {
    Mackenzie: 'blue',
    Ormeau: 'green',
    Redlands: 'red',
    Logan: 'purple',
    City: 'orange',
    Online: 'sky',
  },
  Channels: {
    Facebook: 'blue',
    Instagram: 'purple',
    YouTube: 'red',
    'Campus email': 'pink',
    Announcement: 'yellow',
    Screens: 'grey',
    'Church e-news': 'orange',
    Website: 'teal',
    'Church app': 'sky',
    SMS: 'lime',
    'Print and signs': 'brown',
    Blog: 'green',
  },
  Ministries: {
    Kids: 'orange',
    Youth: 'lime',
    Adults: 'sky',
    Alpha: 'red',
    'Life groups': 'green',
    Prayer: 'purple',
    Baptism: 'teal',
    Missions: 'brown',
  },
  Status: { Idea: 'grey', 'To write': 'orange', 'In review': 'yellow', Ready: 'green', Done: 'blue' },
};

/** A date by week (0 is this week) and weekday (0 is Monday). */
type Slot = readonly [week: number, weekday: number];

interface SampleProject {
  readonly name: string;
  readonly colour: ColourId;
  readonly start: Slot;
  readonly end: Slot;
  readonly archived?: boolean;
}

const PROJECTS: readonly SampleProject[] = [
  { name: 'Carols', colour: 'red', start: [-3, 0], end: [4, 6] },
  { name: 'Community appeal', colour: 'teal', start: [-1, 0], end: [8, 6] },
  { name: 'Kids holiday club', colour: 'orange', start: [0, 0], end: [5, 6] },
  { name: 'Alpha', colour: 'pink', start: [3, 0], end: [16, 6] },
  { name: 'Website refresh', colour: 'sky', start: [-8, 0], end: [10, 6] },
  { name: 'Annual meeting', colour: 'grey', start: [8, 0], end: [14, 6] },
  { name: 'Easter', colour: 'purple', start: [10, 0], end: [19, 6] },
  { name: 'Youth camp', colour: 'lime', start: [15, 0], end: [25, 6] },
  { name: 'Op shop sale', colour: 'brown', start: [-12, 0], end: [-8, 6], archived: true },
];

/** One piece of an event's communications plan, `days` before (negative) or after the event. */
interface PlanStep {
  readonly days: number;
  readonly channel: string;
  readonly title: string;
  readonly caption?: string;
}

const FULL_PLAN: readonly PlanStep[] = [
  { days: -14, channel: 'Facebook', title: 'Save the date', caption: 'Who are you bringing? Tag them here.' },
  { days: -10, channel: 'Instagram', title: 'Behind the scenes' },
  { days: -7, channel: 'Announcement', title: 'Invite a friend' },
  { days: -2, channel: 'SMS', title: 'Reminder', caption: 'See you soon! Parking opens 45 minutes early.' },
  { days: 2, channel: 'Instagram', title: 'Thank-you photos' },
];

const SHORT_PLAN: readonly PlanStep[] = [
  { days: -12, channel: 'Facebook', title: 'Invitation' },
  { days: -7, channel: 'Announcement', title: 'Notice' },
  { days: -1, channel: 'Instagram', title: 'Tomorrow' },
];

/** An event with its own date, and its own copy of the plan, at each campus. */
interface Campaign {
  readonly name: string;
  readonly project?: string;
  readonly ministry?: string;
  readonly plan: readonly PlanStep[];
  /** Days after the first, for an event that runs longer than one. */
  readonly extraDays?: number;
  readonly dates: Partial<Record<Campus, readonly [...Slot, time: string]>>;
}

const CAMPAIGNS: readonly Campaign[] = [
  {
    name: 'Carols',
    project: 'Carols',
    plan: FULL_PLAN,
    dates: {
      Ormeau: [1, 5, '17:30'],
      Mackenzie: [1, 6, '18:00'],
      Redlands: [2, 4, '18:30'],
      Logan: [2, 5, '17:00'],
      City: [2, 6, '19:00'],
      Online: [3, 6, '19:30'],
    },
  },
  {
    name: 'Holiday club',
    project: 'Kids holiday club',
    ministry: 'Kids',
    plan: SHORT_PLAN,
    extraDays: 2,
    dates: { Mackenzie: [4, 1, '09:00'], Redlands: [5, 1, '09:00'] },
  },
  {
    name: 'Alpha launch night',
    project: 'Alpha',
    ministry: 'Alpha',
    plan: SHORT_PLAN,
    dates: {
      Mackenzie: [7, 1, '18:30'],
      City: [7, 1, '18:00'],
      Ormeau: [7, 2, '18:30'],
      Logan: [7, 2, '19:00'],
      Redlands: [7, 3, '18:30'],
      Online: [7, 3, '19:30'],
    },
  },
  {
    name: 'Baptism Sunday',
    ministry: 'Baptism',
    plan: SHORT_PLAN,
    dates: { Mackenzie: [10, 6, '10:00'], Ormeau: [11, 6, '09:30'], Logan: [12, 6, '10:00'] },
  },
  {
    name: 'Annual meeting',
    project: 'Annual meeting',
    plan: SHORT_PLAN,
    dates: { Mackenzie: [13, 6, '12:00'], Online: [13, 6, '12:00'] },
  },
  {
    name: 'Easter services',
    project: 'Easter',
    plan: SHORT_PLAN,
    extraDays: 2,
    dates: {
      Mackenzie: [18, 4, '08:00'],
      Ormeau: [18, 4, '09:00'],
      Redlands: [18, 4, '09:00'],
      Logan: [18, 4, '10:00'],
      City: [18, 4, '18:00'],
      Online: [18, 4, '10:00'],
    },
  },
  {
    name: 'Youth camp',
    project: 'Youth camp',
    ministry: 'Youth',
    plan: FULL_PLAN,
    extraDays: 2,
    dates: { Logan: [24, 4, '17:00'] },
  },
  {
    name: 'Prayer night',
    ministry: 'Prayer',
    plan: SHORT_PLAN,
    dates: { City: [-5, 2, '19:00'], Redlands: [-3, 3, '19:00'] },
  },
  {
    name: 'Op shop sale',
    project: 'Op shop sale',
    plan: SHORT_PLAN,
    dates: { Redlands: [-9, 5, '08:00'], Logan: [-8, 5, '08:00'] },
  },
];

const EMAIL_WEEKS = { first: -3, last: 6 };

/** The sections inside a campus's weekly email, taken in turn. */
const EMAIL_SECTIONS: readonly { readonly title: string; readonly project?: string }[] = [
  { title: 'Carols details', project: 'Carols' },
  { title: 'Kids program update' },
  { title: 'Appeal progress', project: 'Community appeal' },
  { title: 'Serving roster' },
  { title: 'Holiday club sign-ups', project: 'Kids holiday club' },
];

/** One-off things. `at` is the first day and `until` the last. */
interface OneOff {
  readonly title: string;
  readonly at?: Slot;
  readonly until?: Slot;
  readonly labels?: readonly string[];
  readonly projects?: readonly string[];
  readonly fields?: Partial<ItemFields>;
}

const ONE_OFFS: readonly OneOff[] = [
  // Posts shared by several campuses.
  {
    title: 'Appeal launch',
    at: [1, 1],
    labels: ['Mackenzie', 'Ormeau', 'Redlands', 'Logan', 'City', 'Facebook'],
    projects: ['Community appeal'],
    fields: { description: 'Every hamper feeds a local family for a week.' },
  },
  { title: 'Life groups sign-up', at: [5, 2], labels: ['Mackenzie', 'Ormeau', 'Instagram', 'Life groups'] },
  { title: 'Volunteer thank-you', at: [-2, 1], labels: ['Mackenzie', 'Logan', 'Facebook'] },
  { title: 'New service times', at: [9, 0], labels: ['Redlands', 'City', 'Church app'] },

  // Things in two projects.
  {
    title: 'Carols offering for the appeal',
    at: [1, 3],
    labels: ['Mackenzie', 'Church e-news'],
    projects: ['Carols', 'Community appeal'],
    fields: { description: 'Explain where the money goes. Link to the appeal page.' },
  },
  {
    title: 'Easter page on the new site',
    at: [10, 1],
    labels: ['Online', 'Website'],
    projects: ['Easter', 'Website refresh'],
  },

  // Long-running things.
  { title: 'Carols banner', at: [-2, 0], until: [3, 6], labels: ['Online', 'Website'], projects: ['Carols'] },
  {
    title: 'Hamper drop-off signs',
    at: [1, 0],
    until: [5, 6],
    labels: ['Logan', 'Print and signs'],
    projects: ['Community appeal'],
  },
  {
    title: 'Alpha posters up',
    at: [4, 0],
    until: [6, 6],
    labels: ['City', 'Print and signs', 'Alpha'],
    projects: ['Alpha'],
  },
  {
    title: 'Campus pages audit',
    at: [-6, 0],
    until: [-5, 4],
    labels: ['Online', 'Website'],
    projects: ['Website refresh'],
  },
  {
    title: 'Photo shoot at every campus',
    at: [6, 0],
    until: [6, 4],
    labels: [...CAMPUSES],
    projects: ['Website refresh'],
  },

  // Regular events and posts.
  { title: 'Youth night', at: [0, 4], labels: ['Logan', 'Youth'], fields: { type: 'event', time: '19:00' } },
  { title: 'Youth night recap', at: [1, 0], labels: ['Logan', 'Instagram', 'Youth'] },
  {
    title: 'Morning tea',
    at: [0, 2],
    labels: ['Redlands', 'Adults'],
    fields: { type: 'event', time: '10:00' },
  },
  { title: 'Missions update', at: [-1, 6], labels: ['Ormeau', 'Screens', 'Missions'] },
  { title: 'Livestream trailer', at: [0, 3], labels: ['Online', 'YouTube'] },
  { title: 'Why we sing carols', at: [0, 1], labels: ['City', 'Blog'], projects: ['Carols'] },
  { title: 'Summer reading list', at: [2, 1], labels: ['City', 'Blog'] },
  { title: 'Stories from Alpha', at: [6, 1], labels: ['Online', 'Blog', 'Alpha'], projects: ['Alpha'] },
  { title: 'Monthly e-news', at: [-4, 3], labels: ['Mackenzie', 'Church e-news'] },
  { title: 'Monthly e-news', at: [4, 3], labels: ['Mackenzie', 'Church e-news'] },
  { title: 'Monthly e-news', at: [8, 3], labels: ['Mackenzie', 'Church e-news'] },
  {
    title: 'Annual report layout',
    at: [9, 0],
    until: [10, 4],
    labels: ['Print and signs'],
    projects: ['Annual meeting'],
  },
  { title: 'Order Easter banners', at: [13, 1], labels: ['Print and signs'], projects: ['Easter'] },
  { title: 'Proof next month’s posts', at: [0, 3] },

  // Milestones: one for its project only, one shown everywhere, and one with no project.
  { title: 'Carols flyers to print', at: [0, 2], projects: ['Carols'], fields: { type: 'milestone' } },
  {
    title: 'New site goes live',
    at: [9, 1],
    projects: ['Website refresh'],
    fields: { type: 'milestone', showEverywhere: true },
  },
  { title: 'Office closed', at: [3, 0], fields: { type: 'milestone' } },

  // Undated ideas, waiting in the inbox.
  { title: 'Baptism stories', labels: ['Instagram', 'Baptism'] },
  { title: 'Men’s breakfast promo?', labels: ['Adults'] },
  { title: 'New family welcome post' },
  { title: 'Ask the kids team for Easter photos', labels: ['Kids'], projects: ['Easter'] },
  { title: '“How did you hear about us?” survey' },
  { title: 'Hamper volunteers thank-you', labels: ['Facebook'], projects: ['Community appeal'] },
  { title: 'New staff photos', labels: ['Website'], projects: ['Website refresh'] },
  { title: 'Short video on life groups', labels: ['YouTube', 'Life groups'] },
];

/** Ids say what they are for, as a label and a project may share a name. */
const idFor = (kind: 'group' | 'label' | 'project' | 'view', name: string) =>
  `sample-${kind}-${name.toLowerCase().replaceAll(' ', '-')}`;

const VIEWS: readonly {
  readonly name: string;
  readonly starred: boolean;
  readonly settings: ViewSettings;
}[] = [
  {
    name: 'All campuses',
    starred: true,
    settings: {
      scale: 'week',
      rowsBy: idFor('group', 'Campuses'),
      colourBy: idFor('group', 'Channels'),
      filterIds: [],
      cardFields: ['date'],
    },
  },
  {
    name: 'Carols plan',
    starred: true,
    settings: {
      scale: 'week',
      rowsBy: idFor('group', 'Campuses'),
      colourBy: idFor('group', 'Channels'),
      filterIds: [idFor('project', 'Carols')],
      cardFields: ['date', 'labels'],
    },
  },
  {
    name: 'Mackenzie socials',
    starred: false,
    settings: {
      scale: 'week',
      rowsBy: idFor('group', 'Channels'),
      colourBy: idFor('group', 'Status'),
      filterIds: ['Mackenzie', 'Facebook', 'Instagram'].map((name) => idFor('label', name)),
      cardFields: ['date', 'description'],
    },
  },
  {
    name: 'Months by ministry',
    starred: false,
    settings: {
      scale: 'month',
      rowsBy: idFor('group', 'Ministries'),
      colourBy: idFor('group', 'Campuses'),
      filterIds: [],
      cardFields: ['date'],
    },
  },
];

/** The sample plan, with its dates set around today. */
export function samplePlan(today: IsoDate): Plan {
  const monday = startOfWeek(today);
  const on = ([week, weekday]: Slot): IsoDate => addDays(monday, week * 7 + weekday);
  let plan = addLists(EMPTY_PLAN, on);
  let count = 0;

  const add = (
    title: string,
    labels: readonly string[],
    projects: readonly string[],
    fields: Partial<ItemFields>,
  ): string => {
    const id = `sample-item-${++count}`;
    plan = addItem(plan, id, {
      ...BLANK_ITEM,
      ...fields,
      title,
      labelIds: labels.map((name) => idFor('label', name)),
      projectIds: projects.map((name) => idFor('project', name)),
    });
    return id;
  };

  for (const { name, project, ministry, plan: steps, extraDays, dates } of CAMPAIGNS) {
    const projects = project ? [project] : [];
    for (const [campus, [week, weekday, time]] of Object.entries(dates)) {
      const labels = ministry ? [campus, ministry] : [campus];
      const day = on([week, weekday]);
      const endDate = extraDays ? addDays(day, extraDays) : null;
      add(`${name} at ${campus}`, labels, projects, { type: 'event', date: day, endDate, time });
      for (const { days, channel, title, caption = '' } of steps) {
        const date = addDays(day, days);
        add(`${name}: ${title}`, [...labels, channel, statusFor(date, today)], projects, {
          date,
          description: caption,
        });
      }
    }
  }

  // Each campus's weekly email. The two largest list their sections as sub-items.
  for (let week = EMAIL_WEEKS.first; week <= EMAIL_WEEKS.last; week++) {
    const date = on([week, 3]);
    CAMPUSES.forEach((campus, index) => {
      const parentId = add(`${campus} weekly email`, [campus, 'Campus email', statusFor(date, today)], [], {
        date,
      });
      if (index > 1 || week < 0) return;
      for (const turn of [0, 1]) {
        const section = EMAIL_SECTIONS[(week + index * 2 + turn) % EMAIL_SECTIONS.length];
        if (section) add(section.title, [campus], section.project ? [section.project] : [], { parentId });
      }
    });
  }

  for (const { title, at, until, labels = [], projects = [], fields } of ONE_OFFS) {
    add(title, labels, projects, { date: at ? on(at) : null, endDate: until ? on(until) : null, ...fields });
  }

  return plan;
}

function addLists(empty: Plan, on: (slot: Slot) => IsoDate): Plan {
  let plan = empty;
  for (const [group, labels] of Object.entries(GROUPS)) {
    const groupId = idFor('group', group);
    plan = createRecord(plan, 'groups', groupId, { name: group });
    Object.entries(labels).forEach(([name, colour], order) => {
      plan = createRecord(plan, 'labels', idFor('label', name), {
        groupId,
        name,
        colour,
        order,
        description: '',
      });
    });
  }
  for (const { name, colour, start, end, archived = false } of PROJECTS) {
    const fields = { name, colour, start: on(start), end: on(end), archived };
    plan = createRecord(plan, 'projects', idFor('project', name), fields);
  }
  for (const view of VIEWS) plan = createRecord(plan, 'views', idFor('view', view.name), view);
  return plan;
}

/** The nearer the date, the further along the work. */
function statusFor(date: IsoDate, today: IsoDate): string {
  const daysAway = daysBetween(today, date);
  if (daysAway < 0) return 'Done';
  if (daysAway < 7) return 'Ready';
  if (daysAway < 14) return 'In review';
  return daysAway < 42 ? 'To write' : 'Idea';
}
