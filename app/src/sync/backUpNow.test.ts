import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { testPlan } from '../domain/testPlan';
import { backUpNow } from './backUpNow';

const plan = testPlan({ post: {} });
const works = { takeByHand: async () => {} };
const fails = {
  takeByHand: async () => {
    throw new Error('It is full');
  },
};
const account = { getToken: () => 'pass', confirm: async () => {} };

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => void vi.restoreAllMocks());

it('says what was saved in each place', async () => {
  const outcome = (onDevice: typeof works, inDrive: typeof works) =>
    backUpNow(plan, { onDevice, inDrive }, account);
  expect(await outcome(works, works)).toEqual({ onDevice: 'saved', inDrive: 'saved' });
  expect(await outcome(works, fails)).toEqual({ onDevice: 'saved', inDrive: 'failed' });
  expect(await outcome(fails, works)).toEqual({ onDevice: 'failed', inDrive: 'saved' });
});

it('leaves Drive alone when she isn’t signed in, or is in the wrong account', async () => {
  const inDrive = { takeByHand: vi.fn(works.takeByHand) };
  const places = { onDevice: works, inDrive };
  const signedOut = { ...account, getToken: () => null };
  expect(await backUpNow(plan, places, signedOut)).toEqual({ onDevice: 'saved', inDrive: 'signed out' });
  const wrongAccount = { ...account, confirm: () => Promise.reject(new Error('Wrong account')) };
  expect(await backUpNow(plan, places, wrongAccount)).toEqual({ onDevice: 'saved', inDrive: 'failed' });
  expect(inDrive.takeByHand).not.toHaveBeenCalled();
});
