import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GoogleSignIn } from './signIn';

const SCOPE = 'files';
const HOUR = 3_600_000;

/** Just enough of a browser's storage. */
function storage() {
  const saved = new Map<string, string>();
  return {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
    clear: () => saved.clear(),
  };
}

const left = vi.fn();
const location = { origin: 'https://example.com', pathname: '/app/', search: '', hash: '', replace: left };
const signIn = new GoogleSignIn({ clientId: 'id', scope: SCOPE, storageKey: 'google' });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-02-10') });
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  vi.stubGlobal('window', { location, history: { replaceState: () => {} } });
  vi.stubGlobal('fetch', async () => new Response());
  left.mockClear();
  location.hash = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const lastRequest = () => new URL(left.mock.lastCall?.[0]).searchParams;

function comeBackWith(answer: Record<string, string>) {
  location.hash = `#${new URLSearchParams({ state: lastRequest().get('state') ?? '', ...answer })}`;
  signIn.finish();
}

async function connect() {
  await signIn.begin();
  comeBackWith({ access_token: 'pass', expires_in: '3600', scope: SCOPE });
  signIn.setEmail('planner@example.com');
  left.mockClear();
}

it('keeps the pass until just before it runs out', async () => {
  await connect();
  expect(signIn.getToken()).toBe('pass');
  vi.advanceTimersByTime(HOUR - 30_000);
  expect(signIn.getToken()).toBeNull();
  expect(signIn.isConnected()).toBe(true);
});

it('ignores an answer it didn’t ask for', async () => {
  await signIn.begin();
  comeBackWith({ access_token: 'someone else’s', scope: SCOPE, state: 'made up' });
  expect(signIn.isConnected()).toBe(false);
});

it('refuses a pass without access to Drive', async () => {
  await signIn.begin();
  comeBackWith({ access_token: 'pass', scope: 'email' });
  expect(signIn.isConnected()).toBe(false);
});

it('renews quietly once, and never goes round in circles', async () => {
  await connect();
  vi.advanceTimersByTime(HOUR);
  await signIn.renewQuietly(() => true);
  expect(lastRequest().get('prompt')).toBe('none');
  expect(lastRequest().get('login_hint')).toBe('planner@example.com');
  // The answer is lost, and the page loads again and again.
  for (let load = 0; load < 5; load++) await signIn.renewQuietly(() => true);
  expect(left).toHaveBeenCalledTimes(1);
});

it('stops renewing once Google wants to ask her, until she signs in', async () => {
  await connect();
  vi.advanceTimersByTime(HOUR);
  await signIn.renewQuietly(() => true);
  comeBackWith({ error: 'interaction_required' });
  vi.advanceTimersByTime(HOUR);
  await signIn.renewQuietly(() => true);
  expect(left).toHaveBeenCalledTimes(1);
  await signIn.begin();
  expect(left).toHaveBeenCalledTimes(2);
});

it('stays if she has started doing something, or Google can’t be reached', async () => {
  await connect();
  vi.advanceTimersByTime(HOUR);
  await signIn.renewQuietly(() => false);
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('offline');
  });
  await signIn.renewQuietly(() => true);
  expect(await signIn.begin()).toBe(false);
  expect(left).not.toHaveBeenCalled();
});
