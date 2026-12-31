/**
 * Keeps a copy of the app, so that it opens without the internet. With the internet, the latest version
 * is used. It never touches the plan, or anything sent to Google.
 */
const CACHE = 'cadence.grid.app';
const HOME = new URL('./', self.registration.scope).href;
/** After this long on a weak signal, it opens the copy instead. */
const PATIENCE_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(fetchHome().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  const address = url.split(/[?#]/)[0];
  if (method !== 'GET') return;
  if (mode === 'navigate' && (address === HOME || address === `${HOME}index.html`)) {
    event.respondWith(openHome(event));
  } else if (address.startsWith(`${HOME}assets/`)) {
    // A new version's files have new names, so a copy is never out of date.
    event.respondWith(findCopy(address).then((copy) => copy ?? fetch(event.request)));
  }
});

async function openHome(event) {
  const latest = fetchHome();
  event.waitUntil(latest.catch(() => {}));
  const copy = await findCopy(HOME);
  if (!copy) return latest.catch(() => fetch(event.request));
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, copy));
  return Promise.race([latest.catch(() => copy), patience]);
}

const findCopy = async (address) => (await caches.open(CACHE)).match(address);

const filesOf = (html) =>
  [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(([, path]) => new URL(path, HOME).href);

/**
 * Fetches the page and keeps a copy, with the files it names. The version before keeps its files until the
 * next time: when this ends just as the patience above runs out, its page is the one being opened.
 */
async function fetchHome() {
  const page = await fetch(HOME, { cache: 'no-cache' });
  if (!page.ok) throw new Error('The app could not be fetched');
  const html = await page.clone().text();
  const files = filesOf(html);
  const cache = await caches.open(CACHE);
  const before = await cache.match(HOME);
  const filesBefore = before ? filesOf(await before.text()) : [];
  const kept = (await cache.keys()).map((request) => request.url);
  // The page goes in last, so that it is never there without its files.
  await cache.addAll(files.filter((file) => !kept.includes(file)));
  await cache.put(HOME, page.clone());
  await Promise.all(
    kept
      .filter((file) => file !== HOME && !files.includes(file) && !filesBefore.includes(file))
      .map((file) => cache.delete(file)),
  );
  return page;
}
