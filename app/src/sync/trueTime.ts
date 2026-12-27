/** Asks the site that this app came from for the time, which every web server states with its answers. */
export async function fetchTrueTime(): Promise<number> {
  const { headers } = await fetch('./version.json', { method: 'HEAD', cache: 'no-store' });
  // An answer that was kept on the way here says how many seconds ago it was given.
  const time = Date.parse(headers.get('Date') ?? '') + Number(headers.get('Age') ?? 0) * 1000;
  if (!Number.isFinite(time)) throw new Error('The site gave no time');
  return time;
}
