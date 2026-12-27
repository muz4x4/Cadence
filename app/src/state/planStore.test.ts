import { expect, it, vi } from 'vitest';
import { deleteItem, updateItem } from '../domain/itemActions';
import { findLive } from '../domain/records';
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

it('shows a plan saved by another tab', () => {
  const save = vi.fn();
  const store = new PlanStore(plan, save);
  const saved = deleteItem(plan, 'post');
  store.receive(saved);
  expect(store.getPlan()).toBe(saved);
  expect(save).not.toHaveBeenCalled();
});

it('joins unsaved changes with a plan saved by another tab', () => {
  const both = testPlan({ mine: {}, theirs: {} });
  const save = vi.fn().mockImplementationOnce(() => {
    throw new Error('full');
  });
  const store = new PlanStore(both, save);
  store.run((current) => updateItem(current, 'mine', { title: 'My change' }));
  store.receive(updateItem(both, 'theirs', { title: 'Their change' }));

  expect(findLive(store.getPlan(), 'items', 'mine')?.title).toBe('My change');
  expect(findLive(store.getPlan(), 'items', 'theirs')?.title).toBe('Their change');
  expect(store.getSaveFailed()).toBe(false);
  expect(save).toHaveBeenLastCalledWith(store.getPlan());
});
