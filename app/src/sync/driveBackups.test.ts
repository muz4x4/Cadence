import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { updateItem } from '../domain/itemActions';
import { testPlan } from '../domain/testPlan';
import { Drive, type DriveFile } from '../google/drive';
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
  await new DriveBackups(drive, { kind: 'shared', folder: 'Kate’s', sharedFileId: 'hers' }).takeIfDue(plan);
  expect(find).toHaveBeenCalledWith({ cadenceBackup: 'shared', sharedFileId: 'hers' });
  expect(create.mock.lastCall?.[1]).toEqual({
    cadenceBackup: 'shared',
    sharedFileId: 'hers',
    day: '2027-02-10',
  });
});
