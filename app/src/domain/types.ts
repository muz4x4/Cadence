import type { ColourId } from './colours';

/** A calendar day, 'YYYY-MM-DD'. It has no time zone, so a Thursday is a Thursday on every device. */
export type IsoDate = string;

/**
 * Every record carries its own change time, and a delete is a mark rather than a removal.
 * That is what lets two devices merge their plans record by record.
 */
export interface SyncedRecord {
  readonly id: string;
  readonly updatedAt: number;
  readonly deletedAt: number | null;
}

/** A set of labels Kate makes up, such as Campuses or Channels. */
export interface Group extends SyncedRecord {
  readonly name: string;
}

export interface Label extends SyncedRecord {
  readonly groupId: string;
  readonly name: string;
  readonly description: string;
  readonly colour: ColourId;
  /** Position in its group, lowest first. */
  readonly order: number;
}

export interface Project extends SyncedRecord {
  readonly name: string;
  readonly colour: ColourId;
  readonly start: IsoDate | null;
  readonly end: IsoDate | null;
  readonly archived: boolean;
}

export type ItemType = 'item' | 'event' | 'milestone';

export interface Item extends SyncedRecord {
  readonly type: ItemType;
  readonly title: string;
  readonly description: string;
  /** With no date, the item waits in the inbox. */
  readonly date: IsoDate | null;
  readonly endDate: IsoDate | null;
  /** 'HH:MM', 24 hour. */
  readonly time: string | null;
  readonly labelIds: readonly string[];
  readonly projectIds: readonly string[];
  /** Set on a sub-item. Sub-items go one level deep. */
  readonly parentId: string | null;
  /** Milestones only: show it in every view, not only when looking at its project. */
  readonly showEverywhere: boolean;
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

export interface SavedView extends SyncedRecord {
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

/** Everything Kate has entered, with each collection's records kept by id. */
export type Plan = Tables & { readonly schemaVersion: 1 };
