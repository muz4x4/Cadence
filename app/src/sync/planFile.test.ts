import { expect, it } from 'vitest';
import { testPlan } from '../domain/testPlan';
import { samplePlan } from '../sample/samplePlan';
import { readPlanFile, writeBackupFile, writePlanFile } from './planFile';

const plan = testPlan({ post: { title: 'Easter – “He is risen”' } });
const file = writePlanFile('demo', plan);

it('reads back what was written, compressed or not', async () => {
  expect(await readPlanFile(file, ['demo'])).toEqual(plan);
  expect(await readPlanFile(await writeBackupFile('demo', plan), ['demo'])).toEqual(plan);
});

it('makes backups small', async () => {
  const sample = samplePlan('2027-02-11');
  const backup = await writeBackupFile('demo', sample);
  expect(backup.size).toBeLessThan(writePlanFile('demo', sample).size / 8);
});

it('never takes the demo plan for the real one', async () => {
  expect(await readPlanFile(file, ['real'])).toBeNull();
  expect(await readPlanFile(await writeBackupFile('demo', plan), ['real', 'shared'])).toBeNull();
});

it('refuses a backup cut short', async () => {
  const backup = await writeBackupFile('demo', plan);
  expect(await readPlanFile(backup.slice(0, -20), ['demo'])).toBeNull();
});

it.each([
  ['a file cut short', JSON.stringify({ app: 'cadence', kind: 'demo', plan }).slice(0, -5)],
  ['another app’s file', JSON.stringify({ kind: 'demo', plan })],
  [
    'a plan from a newer version',
    JSON.stringify({ app: 'cadence', kind: 'demo', plan: { ...plan, schemaVersion: 2 } }),
  ],
])('refuses %s', async (_, broken) => {
  expect(await readPlanFile(new Blob([broken]), ['demo'])).toBeNull();
});
