import { expect, it, vi } from 'vitest';
import { deleteItem } from '../domain/itemActions';
import { testPlan } from '../domain/testPlan';
import { PlanStore } from './planStore';

const plan = testPlan({ post: {} });

it('saves each change and tells the screens', () => {
  const save = vi.fn();
  const listener = vi.fn();
  const store = new PlanStore(plan, save);
  store.subscribe(listener);
  store.run((current) => deleteItem(current, 'post'));
  expect(save).toHaveBeenCalledExactlyOnceWith(store.getPlan());
  expect(listener).toHaveBeenCalledOnce();
});

it('does not save when nothing changed', () => {
  const save = vi.fn();
  new PlanStore(plan, save).run((current) => current);
  expect(save).not.toHaveBeenCalled();
});

it('keeps the change on screen and reports it when saving fails', () => {
  const store = new PlanStore(plan, () => {
    throw new Error('full');
  });
  store.run((current) => deleteItem(current, 'post'));
  expect(store.getSaveFailed()).toBe(true);
  expect(store.getPlan().items.post?.deletedAt).not.toBeNull();
});
