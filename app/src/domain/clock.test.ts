import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { correctClock, timeNow } from './clock';
import { updateItem } from './itemActions';
import { mergePlans } from './merging';
import { testPlan } from './testPlan';

const TRUE_TIME = Date.parse('2027-02-10T10:00:00+10:00');
const DAY = 86_400_000;

beforeEach(() => void vi.useFakeTimers({ now: TRUE_TIME }));
afterEach(() => {
  correctClock(Date.now());
  vi.useRealTimers();
});

it.each([
  ['fast', DAY],
  ['slow', -DAY],
])('puts a %s clock right, so the later change still wins', (_, error) => {
  const start = testPlan({ post: {} });
  vi.setSystemTime(TRUE_TIME + error);
  correctClock(TRUE_TIME);
  const wrongClock = updateItem(start, 'post', { title: 'From the wrong clock' });
  correctClock(Date.now());

  vi.setSystemTime(TRUE_TIME + 1000);
  const later = updateItem(start, 'post', { title: 'Later' });
  expect(mergePlans(wrongClock, later).items.post?.title).toBe('Later');

  const earlier = { ...start, items: { ...start.items } };
  vi.setSystemTime(TRUE_TIME - 1000);
  const before = updateItem(earlier, 'post', { title: 'Earlier' });
  expect(mergePlans(before, wrongClock).items.post?.title).toBe('From the wrong clock');
});

it('leaves a clock that is close enough alone', () => {
  correctClock(Date.now() + 5000);
  expect(timeNow()).toBe(Date.now());
});
