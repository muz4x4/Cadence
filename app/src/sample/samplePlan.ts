import type { ColourId } from '../domain/colours';
import { addDays, daysBetween, startOfWeek } from '../domain/dates';
import { addItem, BLANK_ITEM, type ItemFields } from '../domain/itemActions';
import {
  addGroup,
  addLabel,
  addProject,
  addView,
  chooseDoneLabel,
  choosePriorityGroup,
} from '../domain/listActions';
import { EMPTY_PLAN, updateRecord } from '../domain/records';
import type { IsoDate, Plan, ViewSettings } from '../domain/types';

/** Made-up data for trying the app. This repo is public, so nothing here may come from a real plan. */

const CAMPUSES = ['North', 'South', 'East', 'West', 'City', 'Online'] as const;
type Campus = (typeof CAMPUSES)[number];

const GROUPS: Record<string, Record<string, ColourId>> = {
  Campuses: {
    North: 'blue',
    South: 'green',
    East: 'red',
    West: 'purple',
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
    Newsletter: 'orange',
    Website: 'teal',
    'Mobile app': 'sky',
    SMS: 'lime',
    'Print and signs': 'brown',
    Blog: 'green',
  },
  Teams: {
    Events: 'orange',
    Students: 'lime',
    Community: 'sky',
    Courses: 'red',
    Volunteers: 'green',
    Fundraising: 'purple',
    Welcome: 'teal',
    Alumni: 'brown',
  },
  Status: { Idea: 'grey', 'To write': 'orange', 'In review': 'yellow', Ready: 'green', Done: 'blue' },
  Priority: { High: 'red', Medium: 'yellow', Low: 'grey' },
};

/** How each campus is keeping up, so that the dashboards have something to say. */
const PACES: Record<Campus, 'ahead' | 'on time' | 'slow' | 'behind'> = {
  North: 'ahead',
  South: 'on time',
  East: 'slow',
  West: 'behind',
  City: 'on time',
  Online: 'ahead',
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
  { name: 'Open day', colour: 'red', start: [-3, 0], end: [4, 6] },
  { name: 'Fundraiser', colour: 'teal', start: [-1, 0], end: [8, 6] },
  { name: 'Holiday program', colour: 'orange', start: [0, 0], end: [5, 6] },
  { name: 'Course launch', colour: 'pink', start: [3, 0], end: [16, 6] },
  { name: 'Website refresh', colour: 'sky', start: [-8, 0], end: [10, 6] },
  { name: 'Annual meeting', colour: 'grey', start: [8, 0], end: [14, 6] },
  { name: 'Community festival', colour: 'purple', start: [10, 0], end: [19, 6] },
  { name: 'Student camp', colour: 'lime', start: [15, 0], end: [25, 6] },
  { name: 'Book sale', colour: 'brown', start: [-12, 0], end: [-8, 6], archived: true },
];

/** One piece of an event's communications plan, `days` before (negative) or after the event. */
interface PlanStep {
  readonly days: number;
  readonly channel: string;
  readonly title: string;
  readonly caption?: string;
  readonly priority?: 'High' | 'Medium';
}

const FULL_PLAN: readonly PlanStep[] = [
  { days: -14, channel: 'Facebook', title: 'Save the date', caption: 'Who are you bringing? Tag them here.' },
  { days: -10, channel: 'Instagram', title: 'Behind the scenes' },
  { days: -7, channel: 'Announcement', title: 'Invite a friend', priority: 'Medium' },
  {
    days: -2,
    channel: 'SMS',
    title: 'Reminder',
    caption: 'See you soon! Parking opens 45 minutes early.',
    priority: 'High',
  },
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
  readonly team?: string;
  readonly plan: readonly PlanStep[];
  /** How long it runs, up to its last day's end. */
  readonly hours: number;
  /** Days after the first, for an event that runs longer than one. */
  readonly extraDays?: number;
  readonly dates: Partial<Record<Campus, readonly [...Slot, time: string]>>;
}

const CAMPAIGNS: readonly Campaign[] = [
  {
    name: 'Open day',
    project: 'Open day',
    plan: FULL_PLAN,
    hours: 4,
    dates: {
      South: [1, 5, '09:30'],
      North: [1, 6, '10:00'],
      East: [2, 4, '12:00'],
      West: [2, 5, '09:00'],
      City: [2, 6, '11:00'],
      Online: [3, 6, '13:00'],
    },
  },
  {
    name: 'Holiday program',
    project: 'Holiday program',
    team: 'Events',
    plan: SHORT_PLAN,
    hours: 3,
    extraDays: 2,
    dates: { North: [4, 1, '09:00'], East: [5, 1, '09:00'] },
  },
  {
    name: 'Information night',
    project: 'Course launch',
    team: 'Courses',
    plan: SHORT_PLAN,
    hours: 2,
    dates: {
      North: [7, 1, '18:30'],
      City: [7, 1, '18:00'],
      South: [7, 2, '18:30'],
      West: [7, 2, '19:00'],
      East: [7, 3, '18:30'],
      Online: [7, 3, '19:30'],
    },
  },
  {
    name: 'Welcome day',
    team: 'Welcome',
    plan: SHORT_PLAN,
    hours: 3,
    dates: { North: [10, 6, '10:00'], South: [11, 6, '09:30'], West: [12, 6, '10:00'] },
  },
  {
    name: 'Annual meeting',
    project: 'Annual meeting',
    plan: SHORT_PLAN,
    hours: 2,
    dates: { North: [13, 6, '12:00'], Online: [13, 6, '12:00'] },
  },
  {
    name: 'Community festival',
    project: 'Community festival',
    plan: SHORT_PLAN,
    hours: 6,
    extraDays: 2,
    dates: {
      North: [18, 4, '08:00'],
      South: [18, 4, '09:00'],
      East: [18, 4, '09:00'],
      West: [18, 4, '10:00'],
      City: [18, 4, '10:00'],
      Online: [18, 4, '10:00'],
    },
  },
  {
    name: 'Student camp',
    project: 'Student camp',
    team: 'Students',
    plan: FULL_PLAN,
    hours: 2,
    extraDays: 2,
    dates: { West: [24, 4, '17:00'] },
  },
  {
    name: 'Trivia night',
    team: 'Fundraising',
    plan: SHORT_PLAN,
    hours: 2,
    dates: { City: [-5, 2, '19:00'], East: [-3, 3, '19:00'] },
  },
  {
    name: 'Book sale',
    project: 'Book sale',
    plan: SHORT_PLAN,
    hours: 5,
    dates: { East: [-9, 5, '08:00'], West: [-8, 5, '08:00'] },
  },
];

const EMAIL_WEEKS = { first: -3, last: 6 };

/** The sections inside a campus's weekly email, taken in turn. */
const EMAIL_SECTIONS: readonly { readonly title: string; readonly project?: string }[] = [
  { title: 'Open day details', project: 'Open day' },
  { title: 'Timetable update' },
  { title: 'Fundraiser progress', project: 'Fundraiser' },
  { title: 'Volunteer roster' },
  { title: 'Holiday program sign-ups', project: 'Holiday program' },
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
    title: 'Fundraiser launch',
    at: [1, 1],
    labels: ['North', 'South', 'East', 'West', 'City', 'Facebook'],
    projects: ['Fundraiser'],
    fields: { description: 'Every dollar goes to scholarships.' },
  },
  { title: 'Volunteer sign-up', at: [5, 2], labels: ['North', 'South', 'Instagram', 'Volunteers'] },
  { title: 'Volunteer thank-you', at: [-2, 1], labels: ['North', 'West', 'Facebook'] },
  { title: 'New opening hours', at: [9, 0], labels: ['East', 'City', 'Mobile app'] },

  // Things in two projects.
  {
    title: 'Open day raffle for the fundraiser',
    at: [1, 3],
    labels: ['North', 'Newsletter'],
    projects: ['Open day', 'Fundraiser'],
    fields: { description: 'Explain where the money goes. Link to the fundraiser page.' },
  },
  {
    title: 'Festival page on the new site',
    at: [10, 1],
    labels: ['Online', 'Website'],
    projects: ['Community festival', 'Website refresh'],
  },

  // Long-running things.
  {
    title: 'Open day banner',
    at: [-2, 0],
    until: [3, 6],
    labels: ['Online', 'Website'],
    projects: ['Open day'],
  },
  {
    title: 'Raffle signs',
    at: [1, 0],
    until: [5, 6],
    labels: ['West', 'Print and signs'],
    projects: ['Fundraiser'],
  },
  {
    title: 'Course posters up',
    at: [4, 0],
    until: [6, 6],
    labels: ['City', 'Print and signs', 'Courses'],
    projects: ['Course launch'],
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

  // A few days each. Some run over a weekend, so they join up by week as well as by day.
  {
    title: 'Print run for the invites',
    at: [0, 1],
    until: [0, 3],
    labels: ['City', 'Print and signs', 'In review', 'High'],
    projects: ['Open day'],
  },
  {
    title: 'Volunteer drive',
    at: [0, 4],
    until: [1, 1],
    labels: ['South', 'Facebook', 'To write', 'High'],
  },
  {
    title: 'Marquee set-up',
    at: [2, 3],
    until: [2, 6],
    labels: ['City'],
    projects: ['Open day'],
  },
  {
    title: 'Holiday program sign-up push',
    at: [2, 5],
    until: [3, 2],
    labels: ['North', 'Instagram', 'Events', 'To write'],
    projects: ['Holiday program'],
  },

  // Regular events and posts.
  {
    title: 'Student night',
    at: [0, 4],
    labels: ['West', 'Students'],
    fields: { type: 'event', time: '19:00', endTime: '21:00' },
  },
  { title: 'Student night recap', at: [1, 0], labels: ['West', 'Instagram', 'Students'] },
  {
    title: 'Morning tea',
    at: [0, 2],
    labels: ['East', 'Community'],
    fields: { type: 'event', time: '10:00', endTime: '11:30' },
  },
  { title: 'Alumni news', at: [-1, 6], labels: ['West', 'Screens', 'Alumni', 'In review'] },
  { title: 'Campus tour trailer', at: [0, 3], labels: ['Online', 'YouTube'] },
  { title: 'Five things to see at open day', at: [0, 1], labels: ['City', 'Blog'], projects: ['Open day'] },
  { title: 'Summer reading list', at: [2, 1], labels: ['City', 'Blog'] },
  {
    title: 'Stories from our courses',
    at: [6, 1],
    labels: ['Online', 'Blog', 'Courses'],
    projects: ['Course launch'],
  },
  { title: 'Monthly newsletter', at: [-4, 3], labels: ['North', 'Newsletter'] },
  { title: 'Monthly newsletter', at: [4, 3], labels: ['North', 'Newsletter'] },
  { title: 'Monthly newsletter', at: [8, 3], labels: ['North', 'Newsletter'] },
  {
    title: 'Annual report layout',
    at: [9, 0],
    until: [10, 4],
    labels: ['Print and signs'],
    projects: ['Annual meeting'],
  },
  {
    title: 'Order festival banners',
    at: [13, 1],
    labels: ['Print and signs'],
    projects: ['Community festival'],
  },
  { title: 'Proof next month’s posts', at: [0, 3] },

  // Milestones: one for its project only, one shown everywhere, and one with no project.
  { title: 'Open day flyers to print', at: [0, 2], projects: ['Open day'], fields: { type: 'milestone' } },
  {
    title: 'New site goes live',
    at: [9, 1],
    projects: ['Website refresh'],
    fields: { type: 'milestone', showEverywhere: true },
  },
  { title: 'Office closed', at: [3, 0], fields: { type: 'milestone' } },

  // Undated ideas, waiting in the inbox.
  { title: 'First week stories', labels: ['Instagram', 'Welcome'] },
  { title: 'Alumni breakfast promo?', labels: ['Alumni'] },
  { title: 'New student welcome post' },
  { title: 'Ask the events team for festival photos', labels: ['Events'], projects: ['Community festival'] },
  { title: '“How did you hear about us?” survey' },
  { title: 'Raffle helpers thank-you', labels: ['Facebook'], projects: ['Fundraiser'] },
  { title: 'New staff photos', labels: ['Website'], projects: ['Website refresh'] },
  { title: 'Short video on volunteering', labels: ['YouTube', 'Volunteers'] },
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
    name: 'Open day plan',
    starred: true,
    settings: {
      scale: 'week',
      rowsBy: idFor('group', 'Campuses'),
      colourBy: idFor('group', 'Channels'),
      filterIds: [idFor('project', 'Open day')],
      cardFields: ['date', 'labels'],
    },
  },
  {
    name: 'North socials',
    starred: false,
    settings: {
      scale: 'week',
      rowsBy: idFor('group', 'Channels'),
      colourBy: idFor('group', 'Status'),
      filterIds: ['North', 'Facebook', 'Instagram'].map((name) => idFor('label', name)),
      cardFields: ['date', 'description'],
    },
  },
  {
    name: 'Months by team',
    starred: false,
    settings: {
      scale: 'month',
      rowsBy: idFor('group', 'Teams'),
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
  let plan = addProjectsAndViews(starterPlan(), on);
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

  for (const { name, project, team, plan: steps, hours, extraDays, dates } of CAMPAIGNS) {
    const projects = project ? [project] : [];
    for (const [campus, [week, weekday, time]] of entriesOf(dates)) {
      const labels = team ? [campus, team] : [campus];
      const day = on([week, weekday]);
      const endDate = extraDays ? addDays(day, extraDays) : null;
      add(`${name} at ${campus}`, labels, projects, {
        type: 'event',
        date: day,
        endDate,
        time,
        endTime: hoursAfter(time, hours),
      });
      for (const { days, channel, title, caption = '', priority } of steps) {
        const date = addDays(day, days);
        const marks = [channel, statusFor(date, today, campus), ...(priority ? [priority] : [])];
        add(`${name}: ${title}`, [...labels, ...marks], projects, {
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
      const parentId = add(
        `${campus} weekly email`,
        [campus, 'Campus email', statusFor(date, today, campus)],
        [],
        {
          date,
        },
      );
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

/** What a real plan starts with: the label groups, and nothing in them to clear out. */
export function starterPlan(): Plan {
  let plan = EMPTY_PLAN;
  for (const [group, labels] of Object.entries(GROUPS)) {
    const groupId = idFor('group', group);
    plan = addGroup(plan, groupId, group);
    for (const [name, colour] of Object.entries(labels)) {
      const id = idFor('label', name);
      plan = updateRecord(addLabel(plan, id, groupId, name), 'labels', id, { colour });
    }
  }
  plan = chooseDoneLabel(plan, idFor('label', 'Done'));
  return choosePriorityGroup(plan, idFor('group', 'Priority'));
}

function addProjectsAndViews(lists: Plan, on: (slot: Slot) => IsoDate): Plan {
  let plan = lists;
  for (const { name, colour, start, end, archived = false } of PROJECTS) {
    const id = idFor('project', name);
    const details = { colour, start: on(start), end: on(end), archived };
    plan = updateRecord(addProject(plan, id, name), 'projects', id, details);
  }
  for (const { name, starred, settings } of VIEWS) {
    const id = idFor('view', name);
    plan = updateRecord(addView(plan, id, name, settings), 'views', id, { starred });
  }
  return plan;
}

const entriesOf = (dates: Campaign['dates']) =>
  Object.entries(dates) as [Campus, NonNullable<Campaign['dates'][Campus]>][];

/** '18:30' and 2 make '20:30'. */
function hoursAfter(time: string, hours: number): string {
  const [hour, minutes] = time.split(':');
  return `${String(Number(hour) + hours).padStart(2, '0')}:${minutes}`;
}

/** The nearer the date, the further along the work, at the campus's own pace. */
function statusFor(date: IsoDate, today: IsoDate, campus: Campus): string {
  const pace = PACES[campus];
  const daysAway = daysBetween(today, date);
  if (daysAway < 0) return pace === 'behind' && daysAway >= -8 ? 'In review' : 'Done';
  if (daysAway <= 7) {
    if (pace === 'ahead') return 'Done';
    return pace === 'on time' ? 'Ready' : 'To write';
  }
  if (daysAway < 14) return 'In review';
  return daysAway < 42 ? 'To write' : 'Idea';
}
