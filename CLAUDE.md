# Cadence

Planning app for a multi-campus church's comms director (Kate). One static page, `index.html`, holding all the HTML, CSS and JavaScript. No build step, no server. GitHub Pages serves `main`, so every push to `main` is live, beta included.

## Two copies of the app
- `/` is the main app, used for Kate's real plan. `beta/` is for trying changes, with demo data only.
- The code is the same file in both. It detects beta from the address (`BETA`), which switches storage keys, backups and labels.
- Build every change in `beta/` first. Never edit the root `index.html` directly.

## New app (`app/` and `next/`)
The replacement for both copies above, in TypeScript and React. `app/README.md` explains the code.
- `app/` is the source. `next/` is the built app, served at `/Cadence/next/`. Never edit `next/` by hand.
- It is separate from `/` and `beta/`: it shares no code with them, and its storage keys start with `cadence.next.`.
- Sample data only until its sync and backups are built and tested.
- For a new version, raise `version` in `app/package.json` and commit `app/` and `next/` together, by pull request.
- Before pushing, in `app/`: `npm run lint`, `npm test`, `npm run build`, `npm run e2e`.
- Keep the layers apart: rules and actions in `src/domain`, saving in `src/storage`, screens in `src/ui`. No unused code.

## Beta release
1. Change `beta/index.html`. Set the new version in `const VERSION` there and in `beta/version.json`; they must match or the update check misleads people.
2. Update the in-app help and `beta/guide/` if anything the user sees has changed.
3. Commit as `Beta vX.Y: what changed`. Beta releases may be pushed straight to `main`, as long as nothing outside `beta/` changes.

## Main release
Only when Muz says to release, and always by pull request. Never push root files straight to `main`.
1. Copy `beta/index.html`, `beta/version.json` and `beta/guide/` over the root copies. Do not copy `beta/manifest.json` or the beta icons.
2. Open a pull request titled `Release vX.Y to main (from beta)`, listing what Kate will notice. Muz merges it once the Tests check is green.

An urgent safety fix may go to main on its own, without beta's unfinished features, if Muz agrees. Apply the same fix to beta first, and number it `vX.Y.1`.

## Checks
- Tests: `node tests/check.mjs`, then `cd tests && npm install && npx playwright install chromium webkit && npx playwright test`. They use a pretend Google Drive. GitHub runs them on every pull request and every push to `main`.
- Beta can be pushed straight to `main`, so run the tests before pushing.
- Every fix or feature that touches saving, backups or sync gets a test. Never weaken or delete a test to make it pass: tell Muz why it fails.
- Say what you checked and what still needs a real iPhone, or a real Google sign-in.

## Rules that protect Kate's plan
- Beta must never open, write to or back up a file marked REAL. Never loosen those `BETA` checks.
- If the saved plan can't be read, stop (`BROKEN` in the code): no saving, backing up or syncing until a good copy is loaded. Sample data is only for a brand new device.
- Plans and backups made by older versions must still load. Changes to the data shape need a conversion step.
- Two devices edit the same plan. Sync merges item by item using each item's change time (`mt`), so never replace that with whole-file overwrites.
- Google permission stays at `drive.file` only. Ask Muz before adding any other.
- This repo is public. Sample data, screenshots and the guide must use demo content, never the real plan.

## Gotchas
- Never rename this repo. It changes the app's web address, and plans on installed copies do not move with it.
- The Google client ID and Picker API key in the code are meant to be public. The key is restricted to `muz4x4.github.io` and the Picker API, so it fails elsewhere, including localhost.
- The Picker key is used only by Switch file. Testing Sync does not test it.
- All of Muz's apps share the `muz4x4.github.io` browser storage. Keep the `cadence` prefix and never clear storage you did not create.
- Cadence plans and schedules only. It does not publish posts or store assets.

## Working with Muz
- Australian English. Short, direct answers with numbered points.
- Say plainly when something is untested or a bad idea.
