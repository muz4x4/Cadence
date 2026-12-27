import { describe, expect, it } from 'vitest';
import { testPlan } from '../domain/testPlan';
import { samplePlan } from '../sample/samplePlan';
import { parsePlan } from './planStorage';

describe('parsePlan', () => {
  const plan = testPlan({ post: { date: '2027-02-11' } });

  it('reads back what was saved', () => {
    expect(parsePlan(JSON.stringify(plan))).toEqual(plan);
    const sample = samplePlan('2027-02-11');
    expect(parsePlan(JSON.stringify(sample))).toEqual(sample);
  });

  it.each([
    ['broken text', '{"schemaVersion":1,'],
    ['nothing', 'null'],
    ['a newer version', JSON.stringify({ ...plan, schemaVersion: 2 })],
    ['a missing collection', JSON.stringify({ ...plan, items: undefined })],
    [
      'an item without the newer fields',
      JSON.stringify({ ...plan, items: { post: { ...plan.items.post, endTime: undefined } } }),
    ],
    [
      'an item placed by something other than a number',
      JSON.stringify({ ...plan, items: { post: { ...plan.items.post, order: 'first' } } }),
    ],
    [
      'a label that doesn’t say whether it means done',
      JSON.stringify({
        ...plan,
        labels: { ...plan.labels, logan: { ...plan.labels.logan, meansDone: undefined } },
      }),
    ],
    [
      'an item on a day that doesn’t exist',
      JSON.stringify({ ...plan, items: { post: { ...plan.items.post, date: '2027-02-30' } } }),
    ],
  ])('refuses %s', (_, text) => {
    expect(parsePlan(text)).toBeNull();
  });
});
