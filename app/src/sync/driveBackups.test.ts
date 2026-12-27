import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { updateItem } from '../domain/itemActions';
import { testPlan } from '../domain/testPlan';
import { Drive, type DriveFile, type Marks } from '../google/drive';
import { DriveBackups } from './driveBackups';

const drive = new Drive({ getToken: () => 'pass', dropToken: () => {} });
const file = (id: string, day: string): DriveFile => ({
  id,
  trashed: false,
  createdTime: '',
  modifiedTime: `${day}T09:00:00Z`,
  appProperties: { cadenceBackup: 'real', day },
});

const REAL = { kind: 'real', folder: 'Backups' } as const;
const plan = testPlan({ post: {} });
const changed = updateItem(plan, 'post', { title: 'Changed' });

beforeEach(() => void vi.useFakeTimers({ now: new Date(2027, 1, 10, 10) }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('makes one file a day, and later ones that day replace it', async () => {
  const files: DriveFile[] = [];
  vi.spyOn(drive, 'find').mockImplementation(async (marks) => ('cadenceBackup' in marks ? files : []));
  vi.spyOn(drive, 'createFolder').mockResolvedValue(file('folder', ''));
  const create = vi.spyOn(drive, 'create').mockImplementation(async () => {
    files.push(file('today', '2027-02-10'));
    return file('today', '2027-02-10');
  });
  const replace = vi.spyOn(drive, 'replace').mockResolvedValue(file('today', '2027-02-10'));

  const backups = new DriveBackups(drive, REAL);
  await backups.takeIfDue(plan);
  await backups.takeIfDue(changed);
  expect([create.mock.calls.length, replace.mock.calls.length]).toEqual([1, 0]);
  vi.advanceTimersByTime(31 * 60_000);
  await backups.takeIfDue(changed);
  expect([create.mock.calls.length, replace.mock.calls.length]).toEqual([1, 1]);
});

it('bins only what is too old', async () => {
  const files = [file('today', '2027-02-10'), file('week', '2027-02-03'), file('ancient', '2026-01-01')];
  vi.spyOn(drive, 'find').mockResolvedValue(files);
  vi.spyOn(drive, 'replace').mockResolvedValue(file('today', '2027-02-10'));
  const bin = vi.spyOn(drive, 'bin').mockResolvedValue();
  await new DriveBackups(drive, REAL).takeIfDue(plan);
  expect(bin.mock.calls).toEqual([['ancient']]);
});

it('waits a while after a failure', async () => {
  const find = vi.spyOn(drive, 'find').mockRejectedValue(new Error('Drive is full'));
  const backups = new DriveBackups(drive, REAL);
  await expect(backups.takeIfDue(plan)).rejects.toThrow('Drive is full');
  await backups.takeIfDue(plan);
  expect(find).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(6 * 60_000);
  await expect(backups.takeIfDue(plan)).rejects.toThrow('Drive is full');
});

it('keeps copies of each shared plan apart from one another', async () => {
  const find = vi.spyOn(drive, 'find').mockResolvedValue([]);
  vi.spyOn(drive, 'createFolder').mockResolvedValue(file('folder', ''));
  const create = vi.spyOn(drive, 'create').mockResolvedValue(file('today', '2027-02-10'));
  await new DriveBackups(drive, { kind: 'shared', folder: 'Planner’s', sharedFileId: 'hers' }).takeIfDue(
    plan,
  );
  expect(find).toHaveBeenCalledWith({ cadenceBackup: 'shared', sharedFileId: 'hers' });
  expect(create.mock.lastCall?.[1]).toEqual({
    cadenceBackup: 'shared',
    sharedFileId: 'hers',
    day: '2027-02-10',
  });
});

describe('one she takes herself', () => {
  /** A Drive that holds what is put in it, with some of her own backups there already. */
  function pretendDrive(mineAlready = 0) {
    const files: DriveFile[] = Array.from({ length: mineAlready }, (_, index) => ({
      ...file(`mine ${index}`, ''),
      createdTime: new Date(2026, 0, index + 1).toISOString(),
      appProperties: { cadenceKeptBackup: 'real' },
    }));
    const add = (name: string, appProperties: Marks) => {
      const time = new Date().toISOString();
      const made = { id: name, trashed: false, createdTime: time, modifiedTime: time, appProperties };
      files.push(made);
      return made;
    };
    vi.spyOn(drive, 'find').mockImplementation(async (marks) =>
      files.filter(({ appProperties }) =>
        Object.entries(marks).every(([key, value]) => appProperties?.[key] === value),
      ),
    );
    const createFolder = vi
      .spyOn(drive, 'createFolder')
      .mockImplementation(async (name, marks) => add(name, marks));
    vi.spyOn(drive, 'create').mockImplementation(async (name, marks) => add(name, marks));
    vi.spyOn(drive, 'replace').mockImplementation(async (id) => file(id, ''));
    const bin = vi.spyOn(drive, 'bin').mockImplementation(async (id) => {
      files.splice(
        files.findIndex((candidate) => candidate.id === id),
        1,
      );
    });
    return { files, createFolder, bin };
  }
  const HERS = 'Cadence backup by you 2027-02-10 10.00.json.gz';
  const AUTOMATIC = 'Cadence backup 2027-02-10.json.gz';

  it('has its own mark, and outlasts the automatic ones', async () => {
    const { files } = pretendDrive();
    const backups = new DriveBackups(drive, REAL);
    await backups.takeByHand(plan);
    expect(files.at(-1)).toMatchObject({ id: HERS, appProperties: { cadenceKeptBackup: 'real' } });

    await backups.takeIfDue(plan);
    expect(drive.replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(31 * 60_000);
    await backups.takeIfDue(changed);
    expect(drive.replace).toHaveBeenCalledExactlyOnceWith(AUTOMATIC, expect.anything());

    // Long after an automatic one of that day would have gone.
    vi.setSystemTime(new Date(2028, 1, 10, 10));
    await backups.takeIfDue(plan);
    expect((await backups.list()).map(({ id, isByHand }) => [id, isByHand])).toEqual([
      ['Cadence backup 2028-02-10.json.gz', false],
      [HERS, true],
    ]);
  });

  it('pushes out only her oldest once there are more than 20', async () => {
    const { bin } = pretendDrive(20);
    const backups = new DriveBackups(drive, REAL);
    await backups.takeIfDue(plan);
    expect(bin).not.toHaveBeenCalled();
    await backups.takeByHand(plan);
    expect(bin.mock.calls).toEqual([['mine 0']]);
  });

  it('counts as saved even if the oldest can’t be cleared out', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { files, bin } = pretendDrive(20);
    bin.mockRejectedValue(new Error('offline'));
    await new DriveBackups(drive, REAL).takeByHand(plan);
    expect(files.at(-1)?.id).toBe(HERS);
  });

  it('is taken during an automatic one, in the same new folder', async () => {
    const { files, createFolder } = pretendDrive();
    const backups = new DriveBackups(drive, REAL);
    await Promise.all([backups.takeIfDue(plan), backups.takeByHand(plan)]);
    expect(createFolder).toHaveBeenCalledTimes(1);
    expect(files.map(({ id }) => id).sort()).toEqual(['Backups', AUTOMATIC, HERS].sort());
  });
});
