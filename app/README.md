# Cadence: the code

A planning app for a church communications director. Time runs across the top, a group of labels makes the rows, and each card is a post, email, event or other item. TypeScript, React and Vite, with no server.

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
| `src/ui`      | The screens                                                                              |
| `src/sample`  | Made-up starting data                                                                    |

`domain` never imports from the other folders, and `npm run lint` fails if it does. The screens change the plan only by running a domain action, such as `run((plan) => deleteItem(plan, id))`. Anything else can use the same actions later, without the screens.

## Rules for the data

- Every record has its own `updatedAt`, and only `domain/records.ts` sets it. Sync will merge record by record.
- A delete sets `deletedAt`. Records are never removed. Archiving sets `archived`, and Settings brings those back.
- Undo (`domain/history.ts`) puts back only the fields each action changed, so it can't lose a change made in another tab.
- If the saved plan can't be read, the app stops and says so. It never overwrites it.
- A change to the shape of the data needs a new `schemaVersion` and a step that converts older plans.
- Storage keys start with `cadence.grid.`. Never change them: plans already on a device would be left behind.

## Releasing

GitHub Pages serves the top folder of `main` at <https://muz4x4.github.io/Cadence/>. `npm run build` puts the built app there: `index.html`, `assets/`, `manifest.json` and the icons. Never edit those by hand. Raise `version` in `package.json`, build, and commit the lot. The Tests check fails if the built files don't match their source.

## Not built yet

Sync and backups come next, and no real plan goes in until they work. After that: repeating dates, copying a campus's plan, then the calendar, cards, list and timeline views.
