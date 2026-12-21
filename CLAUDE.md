# Cadence

Planning app for a multi-campus church's comms director (Kate). One static page, `index.html`, holding all the HTML, CSS and JavaScript. No build step, no server. GitHub Pages serves `main`, so every push to `main` is live, beta included.

## Two copies of the app
- `/` is the main app, used for Kate's real plan. `beta/` is for trying changes, with demo data only.
- The code is the same file in both. It detects beta from the address (`BETA`), which switches storage keys, backups and labels.
- Build every change in `beta/` first. Never edit the root `index.html` directly.

## Beta release
1. Change `beta/index.html`. Set the new version in `const VERSION` there and in `beta/version.json`; they must match or the update check misleads people.
2. Update the in-app help and `beta/guide/` if anything the user sees has changed.
3. Commit as `Beta vX.Y: what changed`. Beta releases may be pushed straight to `main`, as long as nothing outside `beta/` changes.

## Main release
Only when Muz says to release, and always by pull request. Never push root files straight to `main`.
1. Copy `beta/index.html`, `beta/version.json` and `beta/guide/` over the root copies. Do not copy `beta/manifest.json` or the beta icons.
2. Open a pull request titled `Release vX.Y to main (from beta)`, listing what Kate will notice. Muz merges it.

## Checks
- There are no automated tests yet. At minimum, confirm the page's script parses and the app opens in a browser at phone and laptop widths with no console errors.
- Say what you checked and what still needs a real iPhone, or a real Google sign-in.

## Rules that protect Kate's plan
- Beta must never open, write to or back up a file marked REAL. Never loosen those `BETA` checks.
- Plans and backups made by older versions must still load. Changes to the data shape need a conversion step.
- Two devices edit the same plan. Sync merges item by item using each item's change time (`mt`), so never replace that with whole-file overwrites.
- Google permission stays at `drive.file` only. Ask Muz before adding any other.
- This repo is public. Sample data, screenshots and the guide must use demo content, never the real plan.

## Gotchas
- The Google client ID and Picker API key in the code are meant to be public. The key is restricted to `muz4x4.github.io` and the Picker API, so it fails elsewhere, including localhost.
- The Picker key is used only by Switch file. Testing Sync does not test it.
- All of Muz's apps share the `muz4x4.github.io` browser storage. Keep the `cadence` prefix and never clear storage you did not create.
- Cadence plans and schedules only. It does not publish posts or store assets.

## Working with Muz
- Australian English. Short, direct answers with numbered points.
- Say plainly when something is untested or a bad idea.
