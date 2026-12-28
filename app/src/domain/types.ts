import type { ColourId } from './colours';

/** A calendar day, 'YYYY-MM-DD'. It has no time zone, so a Thursday is a Thursday on every device. */
export type IsoDate = string;

/**
 * Every record carries its own change time, and a delete is a mark rather than a removal.
 * That is what lets two devices merge their plans.
 */
export interface SyncedRecord {
  readonly id: string;
  readonly updatedAt: number;
  readonly deletedAt: number | null;
  /** When each part of it last changed: see parts.ts. Without this, `updatedAt` stands for them all. */
  readonly changedAt?: Readonly<Record<string, number>>;
}

/** Anything she can put away without deleting it. */
interface Archivable extends SyncedRecord {
  readonly archived: boolean;
}

/** Anything kept in a list she can drag into her own order. */
interface Listed extends Archivable {
  /** Position in its list, lowest first. */
  readonly order: number;
}

/** A set of labels the owner makes up, such as Campuses or Channels. */
export interface Group extends Listed {
  readonly name: string;
  /** The one group whose first label means "high priority" on the dashboards. */
  readonly isPriorities: boolean;
}

export interface Label extends Listed {
  readonly groupId: string;
  readonly name: string;
  readonly description: string;
  readonly colour: ColourId;
  /** The one label that means an item is finished. Its group is the statuses. */
  readonly meansDone: boolean;
}

export interface Project extends Listed {
  readonly name: string;
  readonly colour: ColourId;
  readonly start: IsoDate | null;
  readonly end: IsoDate | null;
}

export type ItemType = 'item' | 'event' | 'milestone';

export interface Item extends Archivable {
  readonly type: ItemType;
  readonly title: string;
  readonly description: string;
  /** With no date, the item waits in the inbox. */
  readonly date: IsoDate | null;
  readonly endDate: IsoDate | null;
  /** 'HH:MM', 24 hour. */
  readonly time: string | null;
  /** On the last day, or on the only one. */
  readonly endTime: string | null;
  readonly labelIds: readonly string[];
  readonly projectIds: readonly string[];
  /** Set on a sub-item. Sub-items go one level deep. */
  readonly parentId: string | null;
  /** Milestones only: show it in every view, not only when looking at its project. */
  readonly showEverywhere: boolean;
  /** Where she has dragged it to among its neighbours, or null to go by its date: see order.ts. */
  readonly order: number | null;
}

export type TimeScale = 'day' | 'week' | 'month' | 'year';

export type CardField = 'date' | 'labels' | 'projects' | 'description';

/** How the grid is shown. Changing it never changes the items. */
export interface ViewSettings {
  readonly scale: TimeScale;
  /** Facet ids: see facets.ts. */
  readonly rowsBy: string;
  readonly colourBy: string;
  /** Ticked label and project ids. */
  readonly filterIds: readonly string[];
  readonly cardFields: readonly CardField[];
}

export interface SavedView extends Listed {
  readonly name: string;
  readonly starred: boolean;
  readonly settings: ViewSettings;
}

/** The kinds of record a plan holds. */
export interface Collections {
  readonly groups: Group;
  readonly labels: Label;
  readonly projects: Project;
  readonly items: Item;
  readonly views: SavedView;
}

export type Tables = {
  readonly [C in keyof Collections]: Readonly<Record<string, Collections[C]>>;
};

/** Everything the owner has entered, with each collection's records kept by id. */
export type Plan = Tables & { readonly schemaVersion: 1 };

/**
 * Which plan is open: one to practise in, her real one, or a view of someone else's. They are kept
 * apart everywhere: in the browser, in Drive and in the backups.
 */
export type PlanKind = OwnPlanKind | 'shared';
export type OwnPlanKind = 'demo' | 'real';
