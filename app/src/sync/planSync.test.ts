import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addItem, BLANK_ITEM, deleteItem, updateItem } from '../domain/itemActions';
import { asUntouched, replacePlan } from '../domain/merging';
import { liveRecords } from '../domain/records';
import { testPlan } from '../domain/testPlan';
import type { Plan } from '../domain/types';
import { DriveError, type DriveFile } from '../google/drive';
import { PlanStore } from '../state/planStore';
import { type PlanFile, UnreadableFileError } from './driveFiles';
import { type Account, PlanSync, type SyncMemory, WrongAccountError } from './planSync';

/** One pretend file in Drive, shared by every device in a test. */
class PretendFile {
  text: string | null = null;
  reads = 0;
  private looks = 0;
  writes = 0;
  problem: Error | null = null;
  /** Whether Drive will show what a write replaced. */
  keepsRevisions = true;
  private readonly revisions: string[] = [];
  /** Runs once, just before the next write lands. */
  beforeWrite: (() => void) | null = null;

  asPlanFile(canWrite = true): PlanFile {
    const check = async () => this.details();
    return {
      find: check,
      check,
      open: async (plan) => {
        if (this.problem) throw this.problem;
        if (this.text === null) this.put(plan);
        return this.details();
      },
      read: async () => {
        this.reads++;
        if (this.text === 'damaged') throw new UnreadableFileError();
        return JSON.parse(this.text ?? 'null');
      },
      ...(canWrite && {
        write: async (_id: string, plan: Plan) => {
          const { beforeWrite } = this;
          this.beforeWrite = null;
          beforeWrite?.();
          this.writes++;
          this.put(plan);
          return this.details();
        },
        readOverwritten: async (seen, written) => {
          if (!this.keepsRevisions) throw new DriveError('failed');
          const start = this.revisions.lastIndexOf(seen.md5Checksum ?? '');
          const end = this.revisions.lastIndexOf(written.md5Checksum ?? '');
          return this.revisions.slice(start + 1, end).map((text) => JSON.parse(text));
        },
      }),
    };
  }

  /** Makes every device read it afresh. */
  touch() {
    this.text = ` ${this.text}`;
  }

  put(plan: Plan) {
    this.text = JSON.stringify(plan);
    this.revisions.push(this.text);
  }

  private details(): DriveFile {
    if (this.problem) throw this.problem;
    if (this.text === null) throw new DriveError('missing');
    // Drive's own work on a file changes its details, but not what it holds.
    const modifiedTime = `look ${++this.looks}`;
    return { id: 'file', md5Checksum: this.text, trashed: false, createdTime: '', modifiedTime };
  }
}

const connected: Account = {
  isConnected: () => true,
  getToken: () => 'pass',
  isOnline: () => true,
  canReach: async () => true,
  confirm: async () => {},
};

/** Remembers when it last synced, as a device does while the app is closed. */
function memory(at: number | null): SyncMemory {
  let saved = at;
  return {
    load: () => saved,
    save: (now) => {
      saved = now;
    },
  };
}

function device(file: PretendFile, plan: Plan, account = connected, lastSyncedAt: number | null = null) {
  const store = new PlanStore(plan, async () => {});
  const sync = new PlanSync(store, file.asPlanFile(), account, memory(lastSyncedAt));
  store.subscribe(sync.noteChange);
  const add = (title: string) => store.run((now) => addItem(now, title, { ...BLANK_ITEM, title }));
  const titles = () =>
    liveRecords(store.getPlan(), 'items')
      .map((item) => item.title)
      .sort();
  return { store, sync, add, titles };
}

const start = asUntouched(testPlan({ sample: {} }));
let file: PretendFile;
beforeEach(() => {
  file = new PretendFile();
});

describe('two devices', () => {
  async function both() {
    const [ipad, iphone] = [device(file, start), device(file, start)];
    await ipad.sync.sync();
    await iphone.sync.sync();
    return { ipad, iphone };
  }

  it('end up with the same plan, keeping changes made on each', async () => {
    const { ipad, iphone } = await both();
    ipad.add('From the iPad');
    iphone.add('From the iPhone');
    await ipad.sync.sync();
    await iphone.sync.sync();
    await ipad.sync.sync();
    expect(ipad.titles()).toEqual(['From the iPad', 'From the iPhone', 'sample']);
    expect(iphone.store.getPlan()).toEqual(ipad.store.getPlan());
  });

  it('keep what each changed in the same item while offline, and then settle', async () => {
    const { ipad, iphone } = await both();
    ipad.store.run((plan) => updateItem(plan, 'sample', { title: 'Title from the iPad' }));
    iphone.store.run((plan) => updateItem(plan, 'sample', { date: '2027-02-08' }));
    for (const { sync } of [iphone, ipad, iphone, ipad]) await sync.sync();
    for (const { store } of [ipad, iphone]) {
      expect(store.getPlan().items.sample).toMatchObject({
        title: 'Title from the iPad',
        date: '2027-02-08',
      });
    }
    const { writes } = file;
    for (const { sync } of [iphone, ipad, iphone]) await sync.sync();
    expect(file.writes).toBe(writes);
  });

  it('settle down, writing nothing more once they match', async () => {
    const { ipad, iphone } = await both();
    ipad.add('Post');
    for (let round = 0; round < 5; round++) {
      await ipad.sync.sync();
      await iphone.sync.sync();
    }
    expect(file.writes).toBe(1);
  });

  it('don’t fetch back what they have just sent', async () => {
    const { ipad } = await both();
    const { reads } = file;
    ipad.add('Post');
    const states: string[] = [];
    ipad.sync.subscribe(() => states.push(ipad.sync.getStatus().state));
    for (let round = 0; round < 3; round++) await ipad.sync.sync();
    expect(file.reads).toBe(reads);
    expect(states).toEqual(['syncing', 'synced']);
  });

  it('lose nothing when both write at the same moment, and Drive keeps no old versions', async () => {
    file.keepsRevisions = false;
    const { ipad, iphone } = await both();
    ipad.add('From the iPad');
    iphone.add('From the iPhone');
    // The iPhone's whole write lands between the iPad's look at the file and its write.
    file.beforeWrite = () => file.put(iphone.store.getPlan());
    await ipad.sync.sync();
    expect(file.text).not.toContain('From the iPhone');
    await iphone.sync.sync();
    await ipad.sync.sync();
    expect(ipad.titles()).toEqual(['From the iPad', 'From the iPhone', 'sample']);
    expect(iphone.titles()).toEqual(ipad.titles());
  });

  it('get back what one wrote over, even if the other is closed straight away', async () => {
    const { ipad, iphone } = await both();
    ipad.add('From the iPad');
    iphone.add('From the iPhone');
    file.beforeWrite = () => file.put(iphone.store.getPlan());
    await ipad.sync.sync();
    expect(ipad.sync.getStatus().state).toBe('waiting');
    // The iPhone never syncs again.
    await ipad.sync.sync();
    expect(ipad.sync.getStatus().state).toBe('synced');
    expect(ipad.titles()).toEqual(['From the iPad', 'From the iPhone', 'sample']);
    expect(file.text).toContain('From the iPhone');
  });

  it('both lose what one deletes, and it stays deleted', async () => {
    const { ipad, iphone } = await both();
    ipad.store.run((plan) => deleteItem(plan, 'sample'));
    await ipad.sync.sync();
    await iphone.sync.sync();
    await ipad.sync.sync();
    expect([ipad.titles(), iphone.titles()]).toEqual([[], []]);
  });

  it('both follow when one restores a backup', async () => {
    const { ipad, iphone } = await both();
    const backup = ipad.store.getPlan();
    ipad.add('Later');
    await ipad.sync.sync();
    await iphone.sync.sync();
    ipad.store.run((plan) => replacePlan(plan, backup));
    await ipad.sync.sync();
    await iphone.sync.sync();
    await ipad.sync.sync();
    expect([ipad.titles(), iphone.titles()]).toEqual([['sample'], ['sample']]);
  });
});

it('gives a new device the plan in Drive, without its own sample data', async () => {
  const old = device(file, testPlan({ mine: {} }));
  await old.sync.sync();
  const fresh = device(file, asUntouched(testPlan({ mine: { title: 'Sample' }, sample: {} })));
  await fresh.sync.sync();
  expect(fresh.titles()).toEqual(['mine']);
  expect(file.writes).toBe(0);
});

it('keeps changes made offline, and uploads them later', async () => {
  const ipad = device(file, start);
  await ipad.sync.sync();
  file.problem = new DriveError('offline');
  ipad.add('On the train');
  await ipad.sync.sync();
  expect(ipad.sync.getStatus()).toMatchObject({ state: 'offline', problem: null });
  file.problem = null;
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('synced');
  expect(file.text).toContain('On the train');
});

it('uploads what changes while a sync is under way', async () => {
  const ipad = device(file, start);
  await ipad.sync.sync();
  ipad.add('First');
  file.beforeWrite = () => ipad.add('Second');
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('waiting');
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('synced');
  expect(file.text).toContain('Second');
});

it('never writes over a file it can’t read', async () => {
  file.text = 'damaged';
  const ipad = device(file, start);
  ipad.add('Mine');
  await ipad.sync.sync();
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('problem');
  expect(file.text).toBe('damaged');
  expect(ipad.titles()).toEqual(['Mine', 'sample']);
});

it('makes the file again if it was deleted in Drive', async () => {
  const ipad = device(file, start);
  await ipad.sync.sync();
  file.text = null;
  await ipad.sync.sync();
  expect(ipad.sync.getStatus()).toMatchObject({ state: 'waiting', problem: null });
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('synced');
  expect(file.text).toContain('sample');
});

it('touches nothing in a different Google account', async () => {
  const confirm = async () => {
    throw new WrongAccountError('A different account');
  };
  const ipad = device(file, start, { ...connected, confirm });
  await ipad.sync.sync();
  expect(ipad.sync.getStatus()).toMatchObject({ state: 'problem', problem: 'A different account' });
  expect(file.text).toBeNull();
});

it('asks for a sign-in when Google answers, though the device wrongly says it is offline', async () => {
  const ipad = device(file, start, { ...connected, getToken: () => null, isOnline: () => false });
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('sign in');
});

it('asks whether Google answers at most once a minute, unless she taps', async () => {
  vi.useFakeTimers();
  const canReach = vi.fn(async () => false);
  const ipad = device(file, start, { ...connected, getToken: () => null, isOnline: () => false, canReach });
  for (let checks = 0; checks < 20; checks += 1) {
    await ipad.sync.check();
    vi.advanceTimersByTime(2_000);
  }
  expect(canReach).toHaveBeenCalledTimes(1);
  expect(ipad.sync.getStatus().state).toBe('offline');

  canReach.mockResolvedValue(true);
  await ipad.sync.syncNow();
  expect(ipad.sync.getStatus().state).toBe('sign in');
  vi.advanceTimersByTime(61_000);
  await ipad.sync.check();
  expect(canReach).toHaveBeenCalledTimes(3);
  vi.useRealTimers();
});

it('asks for a sign-in only when online', async () => {
  let isOnline = false;
  const ipad = device(file, start, {
    ...connected,
    getToken: () => null,
    isOnline: () => isOnline,
    canReach: async () => isOnline,
  });
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('offline');
  isOnline = true;
  await ipad.sync.sync();
  expect(ipad.sync.getStatus().state).toBe('sign in');
});

it('waits a while after a failure, unless asked', async () => {
  vi.useFakeTimers();
  const ipad = device(file, start);
  file.problem = new DriveError('offline');
  await ipad.sync.check();
  file.problem = null;
  await ipad.sync.check();
  expect(ipad.sync.getStatus().state).toBe('offline');
  vi.advanceTimersByTime(21_000);
  await ipad.sync.check();
  expect(ipad.sync.getStatus().state).toBe('synced');
  vi.useRealTimers();
});

it('only looks at a plan shared by someone else', async () => {
  const owner = device(file, testPlan({ real: {} }));
  await owner.sync.sync();
  const store = new PlanStore(testPlan({ old: {} }), async () => {}, false);
  const sync = new PlanSync(store, file.asPlanFile(false), connected, memory(null));
  await sync.sync();
  expect(liveRecords(store.getPlan(), 'items').map(({ id }) => id)).toEqual(['real']);

  store.run((plan) => updateItem(plan, 'real', { title: 'Changed' }));
  await sync.sync();
  expect(file.writes).toBe(0);
  expect(file.text).not.toContain('Changed');
  expect(store.getPlan().items.real?.title).toBe('real');

  owner.add('Something new');
  await owner.sync.sync();
  await sync.sync();
  expect(store.getPlan().items['Something new']).toBeDefined();
});

describe('deletes from over a year ago', () => {
  const DAY = 86_400_000;
  const START = Date.parse('2027-01-01');
  beforeEach(() => void vi.useFakeTimers({ now: START }));
  afterEach(() => void vi.useRealTimers());

  /** The iPad deletes one item, then goes on being used until `days` later. The iPhone never syncs. */
  async function afterDeleting(days: number) {
    vi.setSystemTime(START);
    const plan = testPlan({ gone: {}, kept: {} });
    const [ipad, iphone] = [device(file, plan), device(file, plan, connected, START)];
    await ipad.sync.sync();
    vi.setSystemTime(START + DAY);
    ipad.store.run((now) => deleteItem(now, 'gone'));
    await ipad.sync.sync();
    vi.setSystemTime(START + days * DAY);
    file.touch();
    await ipad.sync.sync();
    ipad.add('Fresh');
    await ipad.sync.sync();
    return { ipad, iphone };
  }

  it('are cleared from Drive, and not before', async () => {
    await afterDeleting(364);
    expect(file.text).toContain('"gone"');
    file = new PretendFile();
    await afterDeleting(400);
    expect(file.text).not.toContain('"gone"');
  });

  it('don’t come back from a device that missed them', async () => {
    const { ipad, iphone } = await afterDeleting(400);
    iphone.add('Added on the iPhone');
    await iphone.sync.sync();
    await ipad.sync.sync();
    expect(iphone.titles()).toEqual(['Added on the iPhone', 'Fresh', 'kept']);
    expect(ipad.titles()).toEqual(iphone.titles());
  });

  it('take nothing from a device that has never synced', async () => {
    const { ipad } = await afterDeleting(400);
    const fresh = device(file, testPlan({ mine: {} }));
    await fresh.sync.sync();
    await ipad.sync.sync();
    expect(ipad.titles()).toEqual(['Fresh', 'kept', 'mine']);
  });

  it('still reach Drive if they were made on a device that then stopped syncing', async () => {
    const plan = testPlan({ gone: {}, kept: {} });
    const [ipad, iphone] = [device(file, plan), device(file, plan, connected, START)];
    await ipad.sync.sync();
    vi.setSystemTime(START + DAY);
    iphone.store.run((now) => deleteItem(now, 'gone'));
    vi.setSystemTime(START + 400 * DAY);
    await iphone.sync.sync();
    await ipad.sync.sync();
    expect(ipad.titles()).toEqual(['kept']);
  });

  it('settle down once every device has cleared them', async () => {
    const { ipad, iphone } = await afterDeleting(400);
    const { writes } = file;
    for (let round = 0; round < 3; round++) {
      await iphone.sync.sync();
      await ipad.sync.sync();
    }
    expect(file.writes).toBe(writes);
  });
});
