# Cadence

Multi-campus communications management, for any organisation with more than one campus. TypeScript and React, with no server. GitHub Pages serves the top folder of `main` at https://muz4x4.github.io/Cadence/, so every merge to `main` is live.

## Where things are
- `app/` is the source. `app/README.md` explains the code.
- `index.html`, `assets/`, `manifest.json`, `sw.js`, `version.json` and the icons in the top folder are built from it. Never edit them by hand.
- `privacy.html` is the policy that the Google sign-in set-up links to. Keep it at that address.
- The first Cadence, a single HTML file, was removed after commit `631fd98`.

## Releasing
1. Work on a branch. Raise `version` in `app/package.json`.
2. In `app/`: `npm run lint`, `npm test`, `npm run build`, `npm run e2e`. Commit the source and the built files together.
3. Open a pull request listing what the user will notice. Muz says when to merge, once the Tests check is green.

## Checks
- Every fix or feature that touches saving, backups or sync gets a test. Never weaken or delete a test to make it pass: tell Muz why it fails.
- Say what you checked and what still needs a real iPhone, or a real Google sign-in.

## The code
- Keep the layers apart: rules and actions in `src/domain`, saving in `src/storage`, Google in `src/google`, syncing and backups in `src/sync`, screens in `src/ui`. No unused code.

## Rules that protect the owner's plan
- No real plan goes in until Muz or the owner has checked syncing and a restore on real devices with a real Google sign-in.
- The demo plan, the real plan and a plan shared by someone else have separate browser storage, Drive files and backups. Never move data between them. The one exception is a viewer's copy of the real plan, which its owner can restore into it from a file.
- A shared plan is view only. It must never be written to, whatever access its owner gave.
- If the saved plan can't be read, stop: no saving, backing up or syncing until a good copy is loaded. Sample data is only for a brand new device.
- Plans made by older versions must still load. A change to the shape of the data needs a conversion step.
- Two devices edit the same plan. Sync merges record by record, and part by part within each (`src/domain/parts.ts`), using `updatedAt` and `changedAt`, so never replace that with whole-file overwrites.
- Replacing the whole plan (a restore or reset) goes through `replacePlan`, so that other devices follow instead of putting the old one back.
- Google permission stays at `drive.file` only. Ask Muz before adding any other.
- This repo is public. Sample data and screenshots must use demo content, never the real plan. No person's name, job, workplace or real campus goes in code, tests, help, commits or pull requests: write "the user" or "the owner".

## Gotchas
- Never rename this repo. It changes the app's web address, and plans on installed copies do not move with it.
- The Google client ID and Picker API key in `src/sync/googleProject.ts` are meant to be public. The key is restricted to `muz4x4.github.io` and the Picker API, so it fails elsewhere, including localhost.
- Google's file list (`src/google/picker.ts`) is the only script loaded from another site, and only when someone opens a plan shared with them. Add no others.
- All of Muz's apps share the `muz4x4.github.io` browser storage. Keep the `cadence.grid.` prefix and never clear storage you did not create.
- Cadence plans and schedules only. It does not publish posts or store assets.

## Working with Muz
- Australian English. Short, direct answers with numbered points.
- Say plainly when something is untested or a bad idea.
