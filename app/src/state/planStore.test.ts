import { describe, expect, it, vi } from 'vitest';
import { addItem, BLANK_ITEM, deleteItem, updateItem } from '../domain/itemActions';
import { findLive, liveRecords } from '../domain/records';
import { remove } from '../domain/removal';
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

it('keeps the change on screen and reports it when saving fails', async () => {
  const store = new PlanStore(plan, async () => {
    throw new Error('full');
  });
  store.run((current) => deleteItem(current, 'post'));
  await vi.waitFor(() => expect(store.getSaveFailed()).toBe(true));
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

it('joins unsaved changes with a plan saved by another tab', async () => {
  const both = testPlan({ mine: {}, theirs: {} });
  const save = vi.fn().mockImplementationOnce(() => {
    throw new Error('full');
  });
  const store = new PlanStore(both, save);
  store.run((current) => updateItem(current, 'mine', { title: 'My change' }));
  await vi.waitFor(() => expect(store.getSaveFailed()).toBe(true));
  store.receive(updateItem(both, 'theirs', { title: 'Their change' }));

  expect(findLive(store.getPlan(), 'items', 'mine')?.title).toBe('My change');
  expect(findLive(store.getPlan(), 'items', 'theirs')?.title).toBe('Their change');
  await vi.waitFor(() => expect(store.getSaveFailed()).toBe(false));
  expect(save).toHaveBeenLastCalledWith(store.getPlan());
});

it('keeps a change that another tab saved over', () => {
  const both = testPlan({ mine: {}, theirs: {} });
  const save = vi.fn();
  const store = new PlanStore(both, save);
  store.run((current) => updateItem(current, 'mine', { title: 'My change' }));
  // The other tab saved before it had heard of the change here.
  store.receive(updateItem(both, 'theirs', { title: 'Their change' }));
  expect(findLive(store.getPlan(), 'items', 'mine')?.title).toBe('My change');
  expect(findLive(store.getPlan(), 'items', 'theirs')?.title).toBe('Their change');
  expect(save).toHaveBeenLastCalledWith(store.getPlan());
});

describe('undo and redo', () => {
  const titleOf = (store: PlanStore, id = 'post') => findLive(store.getPlan(), 'items', id)?.title;
  const rename = (title: string) => (current: typeof plan) => updateItem(current, 'post', { title });

  it('steps back and forward, saving each time', () => {
    const save = vi.fn();
    const store = new PlanStore(plan, save);
    store.run(rename('One'));
    store.run(rename('Two'));
    store.undo();
    expect(titleOf(store)).toBe('One');
    store.undo();
    expect(titleOf(store)).toBe('post');
    expect([store.getCanUndo(), store.getCanRedo()]).toEqual([false, true]);
    store.redo();
    store.redo();
    expect(titleOf(store)).toBe('Two');
    expect([store.getCanUndo(), store.getCanRedo()]).toEqual([true, false]);
    expect(save).toHaveBeenCalledTimes(6);
    expect(save).toHaveBeenLastCalledWith(store.getPlan());
  });

  it('forgets what was undone once something new is done', () => {
    const store = new PlanStore(plan, vi.fn());
    store.run(rename('One'));
    store.undo();
    store.run(rename('Two'));
    store.redo();
    expect(titleOf(store)).toBe('Two');
    expect(store.getCanRedo()).toBe(false);
  });

  it('remembers 50 steps', () => {
    const store = new PlanStore(plan, vi.fn());
    for (let count = 1; count <= 60; count++) store.run(rename(`Title ${count}`));
    for (let count = 0; count < 60; count++) store.undo();
    expect(titleOf(store)).toBe('Title 10');
  });

  it('does nothing when there is nothing to undo', () => {
    const save = vi.fn();
    const store = new PlanStore(plan, save);
    store.run((current) => current);
    store.undo();
    store.redo();
    expect(store.getPlan()).toBe(plan);
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps what another tab has changed since, even on the same item', () => {
    const store = new PlanStore(plan, vi.fn());
    store.run(rename('Mine'));
    const theirs = addItem(updateItem(store.getPlan(), 'post', { description: 'Theirs' }), 'new', {
      ...BLANK_ITEM,
      title: 'New',
    });
    store.receive(theirs);
    store.undo();
    expect(findLive(store.getPlan(), 'items', 'post')).toMatchObject({
      title: 'post',
      description: 'Theirs',
    });
    expect(titleOf(store, 'new')).toBe('New');
  });

  it('works on a change that couldn’t be saved', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('full'));
    const store = new PlanStore(plan, save);
    store.run(rename('Unsaved'));
    await vi.waitFor(() => expect(store.getSaveFailed()).toBe(true));
    store.undo();
    expect(titleOf(store)).toBe('post');
    await vi.waitFor(() => expect(store.getSaveFailed()).toBe(false));
  });

  it('brings back everything after the whole plan is replaced', () => {
    const mine = addItem(plan, 'mine', { ...BLANK_ITEM, title: 'Mine' });
    const store = new PlanStore(mine, vi.fn());
    store.run(() => testPlan({ fresh: {} }));
    expect(titleOf(store, 'mine')).toBeUndefined();
    store.undo();
    expect(
      liveRecords(store.getPlan(), 'items')
        .map(({ id }) => id)
        .sort(),
    ).toEqual(['mine', 'post']);
    store.redo();
    expect(liveRecords(store.getPlan(), 'items').map(({ id }) => id)).toEqual(['fresh']);
  });

  it('brings a deleted group back with its labels', () => {
    const store = new PlanStore(plan, vi.fn());
    store.run((current) => remove(current, { collection: 'groups', id: 'campuses' }));
    store.undo();
    expect(liveRecords(store.getPlan(), 'labels')).toHaveLength(5);
    expect(findLive(store.getPlan(), 'groups', 'campuses')).toBeDefined();
  });
});
