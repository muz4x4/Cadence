# Cadence: the code

Multi-campus communications management. Time runs across the top, a group of labels makes the rows, and each card is a post, email, event or other item. TypeScript, React and Vite, with no server.

## Commands

| Command                           | What it does                                   |
| --------------------------------- | ---------------------------------------------- |
| `npm install`                     | Installs the tools (Node 22.12 or later)       |
| `npm run dev`                     | Runs the app while you work on it              |
| `npm run lint` / `npm run format` | Checks / fixes style with Biome                |
| `npm test`                        | Unit tests for the rules and saving            |
| `npm run build`                   | Type checks, builds, and updates the live copy |
| `npm run e2e`                     | Browser tests of the built app, so build first |

The iPad and iPhone browser tests use WebKit. Without it, run `TOUCH_BROWSER=chromium npm run e2e`.

## How the code is laid out

| Folder        | Holds                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------- |
| `src/domain`  | The rules: dates, columns, what a view shows, and every action on a plan. Pure functions |
| `src/storage` | Reading, checking and saving in the browser                                              |
| `src/state`   | The store that holds the current plan, and its React hooks                               |
| `src/google`  | Signing in to Google, and reading and writing files in Drive. Knows nothing of Cadence   |
| `src/sync`    | Syncing the plan with its file in Drive, and backups on the device and in Drive          |
| `src/ui`      | The screens                                                                              |
| `src/sample`  | Made-up starting data                                                                    |

Start with `src/main.tsx`. It loads the plan, puts the store and the sync together, and shows the first screen.

`domain` never imports from the other folders, and `npm run lint` fails if it does. The screens change the plan only by running a domain action, such as `run((plan) => deleteItem(plan, id))`. Anything else can use the same actions later, without the screens.

## Rules for the data

- Every record has its own `updatedAt`, and `changedAt` for its parts, such as its title or one label. `domain/records.ts` stamps them. Sync merges record by record (`domain/merging.ts`) and part by part (`domain/parts.ts`), and the newer version of each part wins. Versions before 0.9.0 don't keep `changedAt` up, so what they change counts as the whole record.
- A delete sets `deletedAt`. A year later the record itself is cleared, the next time the device syncs (`withoutOldDeletes`). A device that hasn't synced for over a year drops what has been cleared since, rather than bringing it back (`withoutCleared`). Archiving sets `archived`, and Settings brings those back.
- Undo (`domain/history.ts`) puts back only the fields each action changed, so it can't lose a change made in another tab.
- If the saved plan can't be read, the app stops and says so. It never overwrites it.
- A change to the shape of the data needs a new `schemaVersion` and a step that converts older plans.
- Plans and backups are in IndexedDB, through `Table`. Small settings are in `localStorage`. A plan also waits there if the page closes before it is stored, and `loadPlan` joins it in. Versions before 0.6.0 kept plans there, so this is also how they are moved across.
- Names in the browser's storage start with `cadence.grid.`. Never change them: plans already on a device would be left behind.

## Syncing and backups

- Everything is saved on the device first. `sync/planSync.ts` then compares it with the file in Drive every two seconds while the app is on the screen, and joins the two with `mergePlans`. It keeps no list of changes to send: whatever the file lacks is sent.
- There are three kinds of plan: demo, real, and one shared by someone else, which is view only. Each has its own place in storage, Drive file and backups. Changing plans loads the page again, so two are never in memory together.
- “Back up now” (`sync/backUpNow.ts`) keeps a copy in both places, apart from the automatic ones: the newest 20 in each. In Drive these have their own mark, because every device clears out the files with the automatic one.
- Backups in Drive are compressed. Whoever looks at a shared plan gets a daily copy of it in their own Drive, which its owner can load with “Restore from a file”.
- Drive files are found by hidden marks (`appProperties`), so she can rename or move them.
- What a new device starts with is marked as untouched (`asUntouched`), so it never beats or adds to a plan already in Drive.
- Google gives a page with no server a pass for an hour and no way to extend it. `google/signIn.ts` renews it by going to Google and straight back, only when she isn't in the middle of something.
- `public/sw.js` keeps a copy of the app so that it opens offline.
- The tests use a pretend Google (`e2e/google.ts`). The real sign-in works only at the live address.

## Releasing

GitHub Pages serves the top folder of `main` at <https://muz4x4.github.io/Cadence/>. `npm run build` puts the built app there: `index.html`, `assets/`, `manifest.json`, `sw.js`, `version.json` and the icons. Copies of the app that are already open read `version.json` to see that there is a newer one. Never edit those by hand. Raise `version` in `package.json`, build, and commit the lot. The Tests check fails if the built files don't match their source.

## Not built yet

Repeating dates, copying a campus's plan, then the calendar, cards, list and timeline views.
