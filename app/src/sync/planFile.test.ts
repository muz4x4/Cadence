import { expect, it } from 'vitest';
import { testPlan } from '../domain/testPlan';
import { readPlanFile, writePlanFile } from './planFile';

const plan = testPlan({ post: { title: 'Easter – “He is risen”' } });
const text = writePlanFile('demo', plan);

it('reads back what was written', () => {
  expect(readPlanFile(text, ['demo'])).toEqual(plan);
});

it('never takes the demo plan for the real one', () => {
  expect(readPlanFile(text, ['real'])).toBeNull();
});

it.each([
  ['a file cut short', text.slice(0, -5)],
  ['another app’s file', JSON.stringify({ kind: 'demo', plan })],
  [
    'a plan from a newer version',
    JSON.stringify({ app: 'cadence', kind: 'demo', plan: { ...plan, schemaVersion: 2 } }),
  ],
])('refuses %s', (_, broken) => {
  expect(readPlanFile(broken, ['demo'])).toBeNull();
});
