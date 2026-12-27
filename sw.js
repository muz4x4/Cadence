/**
 * Keeps a copy of the app, so that it opens without the internet. With the internet, the latest version
 * is always used. It never touches the plan, or anything sent to Google.
 */
const CACHE = 'cadence.grid.app';
const HOME = new URL('./', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch(HOME, { cache: 'no-cache' })
      .then(keep)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  const address = url.split(/[?#]/)[0];
  if (method !== 'GET') return;
  if (mode === 'navigate' && (address === HOME || address === `${HOME}index.html`)) {
    event.respondWith(openHome(event));
  } else if (address.startsWith(HOME)) {
    event.respondWith(
      fetch(event.request).catch(async () => (await caches.match(address)) ?? Response.error()),
    );
  }
});

async function openHome(event) {
  try {
    const page = await fetch(event.request);
    if (page.ok) event.waitUntil(keep(page.clone()));
    return page;
  } catch {
    return (await caches.match(HOME)) ?? Response.error();
  }
}

/** Stores the page with the files it names, and lets go of an older version's. */
async function keep(page) {
  if (!page.ok) throw new Error('The app could not be fetched');
  const html = await page.clone().text();
  const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(([, path]) => new URL(path, HOME).href);
  const cache = await caches.open(CACHE);
  const kept = (await cache.keys()).map((request) => request.url);
  // The page goes in last, so that it is never there without its files.
  await cache.addAll(files.filter((file) => !kept.includes(file)));
  await cache.put(HOME, page);
  await Promise.all(
    kept.filter((file) => file !== HOME && !files.includes(file)).map((file) => cache.delete(file)),
  );
}
