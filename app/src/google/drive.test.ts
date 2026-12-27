import { afterEach, expect, it, vi } from 'vitest';
import { Drive } from './drive';

afterEach(() => vi.unstubAllGlobals());

const dropToken = vi.fn();
const drive = new Drive({ getToken: () => 'pass', dropToken });

it('counts a connection lost partway through as being offline', async () => {
  const cutOff = new ReadableStream({ start: (stream) => stream.error(new TypeError('lost')) });
  vi.stubGlobal('fetch', async () => new Response(cutOff));
  await expect(drive.read('file')).rejects.toMatchObject({ problem: 'offline' });
});

it.each([
  [401, 'signed out'],
  [404, 'missing'],
  [403, 'failed'],
  [500, 'failed'],
])('explains error %i', async (status, problem) => {
  vi.stubGlobal('fetch', async () => new Response('{"error":{"message":"Why"}}', { status }));
  await expect(drive.read('file')).rejects.toMatchObject({ problem });
});

it('never looks at files shared with her when finding her own', async () => {
  const fetched = vi.fn(async (_url: string) => new Response('{"files":[]}'));
  vi.stubGlobal('fetch', fetched);
  await drive.find({ cadencePlan: 'real' });
  const query = new URL(fetched.mock.lastCall?.[0] ?? '').searchParams.get('q');
  expect(query).toContain("'me' in owners");
  expect(query).toContain("key='cadencePlan' and value='real'");
});
