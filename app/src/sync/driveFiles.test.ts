import { afterEach, expect, it, vi } from 'vitest';
import { testPlan } from '../domain/testPlan';
import { Drive, type DriveFile } from '../google/drive';
import { ownPlanFile } from './driveFiles';
import { writePlanFile } from './planFile';

const drive = new Drive({ getToken: () => 'pass', dropToken: () => {} });
const details = (md5Checksum: string): DriveFile => ({
  id: 'file',
  md5Checksum,
  trashed: false,
  createdTime: '',
  modifiedTime: '',
});
const theirs = testPlan({ theirs: {} });

/** What was overwritten, if these are the fingerprints Drive has kept, oldest first. */
async function readOverwritten(kept: string[]) {
  const revisions = kept.map((md5Checksum, index) => ({ id: `${index}`, md5Checksum }));
  vi.spyOn(drive, 'listRevisions').mockResolvedValue(revisions);
  const read = vi
    .spyOn(drive, 'readRevision')
    .mockImplementation(async (_, id) =>
      writePlanFile(kept[Number(id)] === 'demo' ? 'demo' : 'real', theirs),
    );
  const plans = await ownPlanFile(drive, 'real').readOverwritten?.(details('seen'), details('written'));
  return { plans, read: read.mock.calls.map(([, id]) => id) };
}

afterEach(() => vi.restoreAllMocks());

it.each([
  ['nothing came between', ['old', 'seen', 'written'], []],
  ['another device saved in between', ['old', 'seen', 'theirs', 'written'], ['2']],
  ['something is saved afterwards', ['seen', 'theirs', 'written', 'later'], ['1']],
  ['the same contents had been there before', ['seen', 'old', 'seen', 'theirs', 'written'], ['3']],
  ['Drive no longer has what this device saw', ['theirs', 'written'], []],
])('reads only what was overwritten when %s', async (_, kept, expected) => {
  const { plans, read } = await readOverwritten(kept);
  expect(read).toEqual(expected);
  expect(plans).toEqual(expected.map(() => theirs));
});

it('takes in nothing from another kind of plan', async () => {
  expect((await readOverwritten(['seen', 'demo', 'written'])).plans).toEqual([]);
});
