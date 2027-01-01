/**
 * A test between two Google accounts: can one person's app change a file that the other person owns? It makes two
 * small files of its own, marked `sharingTest`, and touches nothing else. Not part of Cadence, and not built from
 * app/. It is at beta/ because Google sends a sign-in back only to addresses on its list, and this one is there.
 * Remove it once sharing has been decided.
 */
const PROJECT = {
  number: '495119962134',
  clientId: '495119962134-6qgv0cf8enbe328b5552ui2o83cg9u0d.apps.googleusercontent.com',
  apiKey: 'AIzaSyC3GsyFUC_2hXXaIynNpGj7LHZ1iNOd_Sw',
};
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOADS = 'https://www.googleapis.com/upload/drive/v3/files';
const EACH = 10;
const CHECK_EVERY = 3_000;
const KEYS = { state: 'cadence.grid.sharetest.state', pass: 'cadence.grid.sharetest.pass', pending: 'cadence.grid.sharetest.pending' };

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const load = (store, key) => {
  try {
    return JSON.parse(store.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** `part` 1 makes the first file, and 2 is whoever gets the link. Kept, so that closing the page loses nothing. */
let state = load(localStorage, KEYS.state) ?? { part: 1 };
let pass = load(sessionStorage, KEYS.pass);
let busy = false;
const keep = (changes) => {
  state = { ...state, ...changes };
  localStorage.setItem(KEYS.state, JSON.stringify(state));
};

// ---- Google ----

class GoogleError extends Error {
  constructor(status, reason) {
    super(`Google answered ${status}${reason ? ` (${reason})` : ''}`);
    this.status = status;
  }
}

const token = () => (pass && Date.now() < pass.expiresAt - 60_000 ? pass.token : null);

async function ask(method, url, body, type) {
  const response = await fetch(url, {
    method,
    body,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token()}`, ...(type ? { 'Content-Type': type } : {}) },
  });
  if (response.ok) return response;
  const problem = await response.json().catch(() => null);
  throw new GoogleError(response.status, problem?.error?.errors?.[0]?.reason);
}
const askJson = async (method, url, body) =>
  (await ask(method, url, body && JSON.stringify(body), body && 'application/json')).json();

/** What Google answered, for a question whose refusal is a result and not a fault. */
async function tryIt(question) {
  try {
    await question();
    return 200;
  } catch (error) {
    if (error instanceof GoogleError) return error.status;
    throw error;
  }
}

const read = async (id) => (await ask('GET', `${FILES}/${id}?alt=media`)).json();
const write = (id, contents) =>
  ask('PATCH', `${UPLOADS}/${id}?uploadType=media&fields=id`, JSON.stringify(contents), 'application/json');

async function makeFile(name, contents, email) {
  const details = { name, mimeType: 'application/json', appProperties: { sharingTest: '1' } };
  const { id } = await askJson('POST', `${FILES}?fields=id`, details);
  await write(id, contents);
  await share(id, email);
  return id;
}
const share = (id, emailAddress) =>
  askJson('POST', `${FILES}/${id}/permissions?sendNotificationEmail=false&fields=id`, { type: 'user', role: 'writer', emailAddress });

function signIn() {
  const note = crypto.randomUUID();
  sessionStorage.setItem(KEYS.pending, JSON.stringify(note));
  const query = new URLSearchParams({
    client_id: PROJECT.clientId,
    redirect_uri: location.origin + location.pathname.replace(/index\.html$/, ''),
    response_type: 'token',
    scope: SCOPE,
    state: note,
    prompt: 'select_account',
  });
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${query}`);
}

/** Takes the sign-in, or the other person's file, out of the address. */
function readAddress() {
  const answer = new URLSearchParams(location.hash.slice(1));
  if (!answer.size) return;
  history.replaceState(null, '', location.pathname);
  const theirs = answer.get('with');
  if (theirs && /^[\w-]{10,100}$/.test(theirs) && theirs !== state.first) {
    state = { part: 2, first: theirs };
    keep({});
  }
  if (!answer.has('state')) return;
  const expected = load(sessionStorage, KEYS.pending);
  sessionStorage.removeItem(KEYS.pending);
  if (answer.get('state') !== expected) return say('That sign-in got lost on the way. Please sign in again.');
  if (!answer.get('access_token')) return say('Google didn’t sign you in. Please try again.');
  if (!(answer.get('scope') ?? '').split(' ').includes(SCOPE)) return say('The test needs the Google Drive box ticked. Please sign in again and tick it.');
  pass = { token: answer.get('access_token'), expiresAt: Date.now() + (Number(answer.get('expires_in')) || 3600) * 1000 };
  sessionStorage.setItem(KEYS.pass, JSON.stringify(pass));
}

let loading = null;
function loadPicker() {
  loading ??= new Promise((resolve, reject) => {
    const fail = () => {
      loading = null;
      reject(new Error('Google’s file list couldn’t be opened.'));
    };
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.onerror = fail;
    script.onload = () => window.gapi.load('picker', { callback: () => resolve(window.google.picker), onerror: fail });
    document.head.append(script);
  });
  return loading;
}

/** `all` shows every file shared with them, in case the single file doesn't show. */
async function pick(id, all) {
  const picker = await loadPicker();
  const view = new picker.DocsView(picker.ViewId.DOCS);
  if (all) view.setMimeTypes('application/json').setOwnedByMe(false).setMode(picker.DocsViewMode.LIST);
  else view.setFileIds(id);
  return new Promise((resolve) => {
    new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token())
      .setDeveloperKey(PROJECT.apiKey)
      .setAppId(PROJECT.number)
      .setTitle('Choose “Cadence sharing test”')
      .setCallback(({ action, docs }) => {
        if (action === picker.Action.PICKED) resolve(docs?.[0]?.id ?? null);
        if (action === picker.Action.CANCEL) resolve(null);
      })
      .build()
      .setVisible(true);
  });
}

// ---- The test ----

/** Both files hold this. Joining two copies loses nothing from either, whichever was written last. */
const empty = { entries: [], ready: false, second: null, reports: {} };
function join(a, b) {
  const reports = { ...a.reports };
  for (const [part, report] of Object.entries(b.reports ?? {})) if (!reports[part] || report.at > reports[part].at) reports[part] = report;
  return { entries: [...new Set([...a.entries, ...b.entries])].sort(), ready: a.ready || b.ready, second: a.second ?? b.second, reports };
}

/** Checks the other person's file, and changes it. */
async function checkFile(id) {
  const details = await askJson('GET', `${FILES}/${id}?fields=appProperties,ownedByMe,capabilities(canEdit)`);
  const before = { ...empty, ...(await read(id)) };
  const mark = `changed by ${state.part}`;
  const changed = await tryIt(() => write(id, join(before, { ...empty, entries: [mark] })));
  const found = {
    changed: changed === 200 && (await read(id)).entries.includes(mark),
    changeAnswer: changed,
    canEdit: details.capabilities?.canEdit ?? null,
    ownedByMe: details.ownedByMe ?? null,
    marksSeen: details.appProperties?.sharingTest === '1',
  };
  const list = async (more) => {
    const q = `appProperties has { key='sharingTest' and value='1' } and trashed=false${more}`;
    return (await askJson('GET', `${FILES}?${new URLSearchParams({ q, fields: 'files(id)' })}`)).files.some((file) => file.id === id);
  };
  const extra = {};
  try {
    extra.inList = await list('');
    extra.inOwnList = await list(" and 'me' in owners");
    Object.assign(extra, await checkHistory(id));
  } catch (error) {
    extra.stopped = error.message;
  }
  return { ...found, ...extra };
}

/** Whether a copy that was written over can be fetched, as it is and once it is marked to be kept. */
async function checkHistory(id) {
  const { revisions = [] } = await askJson('GET', `${FILES}/${id}/revisions?fields=revisions(id)&pageSize=1000`);
  const old = revisions.at(-2);
  if (!old) return { oldCopies: revisions.length };
  const address = `${FILES}/${id}/revisions/${old.id}`;
  const fetchOld = () => tryIt(() => ask('GET', `${address}?alt=media`));
  const mark = (keepForever) => tryIt(() => askJson('PATCH', `${address}?fields=id`, { keepForever }));
  const oldAsItIs = await fetchOld();
  const marking = await mark(true);
  const oldOnceMarked = await fetchOld();
  if (marking === 200) await mark(false);
  return { oldCopies: revisions.length, oldAsItIs, marking, oldOnceMarked };
}

/** What this page knows that should be in the first file. */
const mine = () => ({
  entries: state.entries ?? [],
  ready: state.part === 1 && Boolean(state.second),
  second: state.second ?? null,
  reports: state.report ? { [state.part]: state.report } : {},
});

/** Reads the first file, and puts back whatever of this person's isn't in it. The way a shared plan would work. */
let confirmed = new Set();
async function syncFirst() {
  const there = { ...empty, ...(await read(state.first)) };
  const lost = [...confirmed].filter((entry) => !there.entries.includes(entry));
  for (const entry of lost) confirmed.delete(entry);
  if (lost.length) keep({ overwritten: (state.overwritten ?? 0) + lost.length });
  const joined = join(there, mine());
  if (JSON.stringify(joined) !== JSON.stringify(join(there, empty))) {
    await write(state.first, joined);
    for (const entry of state.entries ?? []) confirmed.add(entry);
  }
  state.seen = joined;
  return joined;
}

async function makeChanges() {
  for (let number = (state.entries ?? []).length + 1; number <= EACH; number += 1) {
    keep({ entries: [...(state.entries ?? []), `${state.part}-${String(number).padStart(2, '0')}`] });
    await syncFirst();
    show();
    await wait(200 + Math.random() * 1_200);
  }
}

const countOf = (part) => (state.seen?.entries ?? []).filter((entry) => entry.startsWith(`${part}-`)).length;
const isAllThere = () => countOf(1) === EACH && countOf(2) === EACH;

/** One step at a time, for as long as the page is open. */
async function carryOn() {
  for (;;) {
    await wait(busy || !token() ? 500 : CHECK_EVERY);
    if (busy || !token() || state.over || !state.first || (state.part === 2 && !state.check)) continue;
    try {
      const seen = await syncFirst();
      if (state.part === 1 && seen.second && !state.second) {
        keep({ second: seen.second });
        await syncFirst();
      }
      if (seen.ready || (state.part === 1 && state.second)) await makeChanges();
      if (state.second && state.part === 2 && !state.changeArrived) {
        keep({ changeArrived: (await read(state.second)).entries.includes('changed by 1') });
      }
      const report = { check: state.check ?? null, all: isAllThere(), overwritten: state.overwritten ?? 0 };
      const { at: _at, ...last } = state.report ?? {};
      if (JSON.stringify(report) !== JSON.stringify(last)) {
        keep({ report: { ...report, at: Date.now() } });
        await syncFirst();
      }
      say('');
    } catch (error) {
      explain(error);
    }
    show();
  }
}

// ---- The screen ----

const say = (words) => {
  $('problem').textContent = words;
};
function explain(error) {
  if (error instanceof GoogleError && error.status === 401) {
    pass = null;
    sessionStorage.removeItem(KEYS.pass);
    say('Google needs you to sign in again. Nothing is lost.');
  } else if (error instanceof GoogleError) say(`${error.message}. Please send a screenshot of this page.`);
  else say(navigator.onLine ? `Something went wrong: ${error.message}` : 'You’re offline. The test goes on when you’re back.');
}

function make(tag, words, more = {}) {
  return Object.assign(document.createElement(tag), { textContent: words, ...more });
}
function button(words, press, className = '') {
  return make('button', words, {
    type: 'button',
    className,
    onclick: async () => {
      if (busy) return;
      busy = true;
      say('');
      for (const each of document.querySelectorAll('button')) each.disabled = true;
      try {
        await press();
      } catch (error) {
        explain(error);
      }
      busy = false;
      show(true);
    },
  });
}

async function choose(id, all) {
  const before = await tryIt(() => askJson('GET', `${FILES}/${id}?fields=id`));
  if (before !== 200) {
    const picked = await pick(id, all);
    if (!picked) return;
    if (picked !== id) return say('That was a different file. Please choose “Cadence sharing test”.');
  }
  const check = { beforeChoosing: state.beforeChoosing ?? before, ...(await checkFile(id)) };
  keep({ beforeChoosing: check.beforeChoosing });
  if (!check.changed) {
    say(`Your app could open the file but not change it. Google answered ${check.changeAnswer}. Please send a screenshot.`);
  }
  if (state.part === 2 && !state.second) {
    const { owners } = await askJson('GET', `${FILES}/${id}?fields=owners(emailAddress)`);
    const email = owners?.[0]?.emailAddress;
    if (!email) throw new Error('Google didn’t say who shared the file.');
    keep({ second: await makeFile('Cadence sharing test 2', empty, email) });
  }
  keep({ check });
}

const chooseButtons = (id) => [
  button('Choose the file', () => choose(id, false)),
  button('Can’t see it? Show everything shared with me', () => choose(id, true), 'plain'),
];

function stepNow() {
  if (!token()) {
    const welcome = state.part === 2 && !state.check ? 'Somebody has asked you to help test sharing. It takes about 3 minutes.' : 'Sign in with the Google account you use for Cadence.';
    return [make('p', welcome), button('Sign in with Google', async () => signIn())];
  }
  if (state.over) return [make('p', 'Your test file is in Google Drive’s bin. You can close this page.')];
  if (state.part === 1 && !state.first) {
    const box = make('input', '', { type: 'email', autocomplete: 'off', placeholder: 'name@gmail.com', ariaLabel: 'The other person’s Google email', value: state.draft ?? '' });
    return [
      make('p', 'Who is helping? Type the email address of their Google account. It goes only to Google, to share the test file.'),
      box,
      button('Make the test file and share it', async () => {
        const email = box.value.trim();
        if (!/^\S+@\S+\.\S+$/.test(email)) return say('Please type their Google email address.');
        keep({ draft: email });
        keep({ first: await makeFile('Cadence sharing test', empty, email), draft: '' });
      }),
    ];
  }
  if (state.part === 1 && !state.second) {
    const link = `${location.origin}${location.pathname}#with=${state.first}`;
    return [
      make('p', 'Send them this link, then come back and keep this page open.'),
      button(navigator.share ? 'Send the link' : 'Copy the link', async () => {
        if (navigator.share) await navigator.share({ url: link }).catch(() => undefined);
        else await navigator.clipboard.writeText(link);
      }),
      make('p', link, { className: 'link' }),
      make('p', 'Waiting for them to choose the file…'),
    ];
  }
  const id = state.part === 1 ? state.second : state.first;
  if (!state.check) {
    return [make('p', state.part === 1 ? 'Their part works. Now choose the file that they have shared with you.' : 'Google will show one file. Tap it, then tap Select.'), ...chooseButtons(id)];
  }
  if (isFinished()) return [];
  return [make('p', 'Keep this page open, and the screen on, until the results are finished.')];
}

const otherReport = () => state.seen?.reports?.[state.part === 1 ? 2 : 1];
const isFinished = () => Boolean(state.check && otherReport()?.check && isAllThere() && otherReport().all && (state.part === 1 || state.changeArrived));

function showResults() {
  const other = otherReport();
  const started = Boolean(state.check || state.second || state.over);
  $('resultsTitle').hidden = !started;
  if (!started) return $('results').replaceChildren();
  const sign = (check) => (check ? (check.changed ? 'good' : 'bad') : 'wait');
  const [ours, theirs] = [sign(state.check), sign(other?.check)];
  const overwritten = (state.overwritten ?? 0) + (other?.overwritten ?? 0);
  const arrived = countOf(1) + countOf(2);
  $('results').replaceChildren(
    make('li', 'Your app can change their file', { className: ours }),
    make('li', 'Their app can change your file', { className: theirs }),
    make('li', `Both saving at once: ${arrived} of ${EACH * 2} changes arrived${overwritten ? `. ${overwritten} written over, then put back` : ''}`, { className: isAllThere() && other?.all ? 'good' : 'wait' }),
  );
  const passed = isFinished() && ours === 'good' && theirs === 'good';
  const failed = ours === 'bad' || theirs === 'bad';
  $('verdict').textContent = passed ? 'Passed. Please take a screenshot.' : failed ? 'It didn’t work. Please take a screenshot.' : 'Still going…';
  $('details').textContent = [state.check && `You: ${inShort(state.check)}`, other?.check && `Them: ${inShort(other.check)}`].filter(Boolean).join(' · ');
}
/** For whoever reads the screenshot. */
const inShort = (check) =>
  ['beforeChoosing', 'changeAnswer', 'canEdit', 'ownedByMe', 'marksSeen', 'inList', 'inOwnList', 'oldCopies', 'oldAsItIs', 'marking', 'oldOnceMarked', 'stopped']
    .filter((name) => check[name] !== undefined)
    .map((name) => `${name} ${check[name]}`)
    .join(', ');

let shownStep = '';
/** Leaves the step alone unless it has changed, or a tap or what is being typed could be lost. */
function show(isForced = false) {
  const now = JSON.stringify([Boolean(token()), state.part, state.first, state.second, Boolean(state.check), state.over, isFinished()]);
  if (!busy && (isForced || now !== shownStep)) {
    shownStep = now;
    $('step').replaceChildren(...stepNow());
    const own = state.part === 1 ? state.first : state.second;
    $('end').replaceChildren(
      ...(own && token() && !state.over && (isFinished() || state.check)
        ? [button(isFinished() ? 'Finished: bin my test file' : 'Stop, and bin my test file', async () => {
            await askJson('PATCH', `${FILES}/${own}?fields=id`, { trashed: true });
            keep({ over: true });
          }, 'plain')]
        : []),
    );
  }
  showResults();
}

readAddress();
show(true);
if (token()) {
  askJson('GET', 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)').then(
    ({ user }) => {
      $('who').textContent = `Signed in as ${user.emailAddress}. `;
      $('who').append(make('a', 'Not you?', { href: '#', onclick: () => signIn() }));
    },
    (error) => {
      explain(error);
      show(true);
    },
  );
}
carryOn();
