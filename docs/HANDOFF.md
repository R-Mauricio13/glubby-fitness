# Handoff

Update this at the end of every session: what changed, where things stand, what to do next.

## Where things stand — 2026-12-10, 11:45 (Toronto)

### This session (2026-12-10, late morning)
- **Live testing** works on RJ's phone: Expo Go + `node scripts/live.mjs --branch live` on his computer, which pulls
  `live` every 8 s and restarts Metro (with `--clear`) on dependency or app-config changes. Guide: `docs/LIVE-TESTING.md`.
- Fixes and features from his first phone run, all on `live`:
  - Tab bar and screen bottoms now clear Android's navigation bar (safe-area insets).
  - Speed: data version moved out of the app context, `useData` is focus-aware (hidden screens catch up when
    shown), workout swipes no longer reload everything, React Compiler on (checked: memo caches in the bundle).
  - Warm-ups per exercise in the program builder (any scheme, off by default, one-tap 50/80 preset); new exercises
    default to 3 × 10; "+ Add a set" in workouts for that day only.
- Checks: tsc, eslint, web build, Playwright click-through (program → warm-ups → workout → add/remove set → review).

### Latest build / release
- **`live` is ahead of `main`** by everything above; `main` = v0.1.0 + handoff kit (build `8c82952` passed).
- Released **v0.1.0** (on RJ's phone as an APK): https://github.com/R-Mauricio13/glubby-fitness/releases/tag/v0.1.0

### What RJ is testing
- The `live` branch in Expo Go. He must restart `live.mjs` once by hand (`--clear`) to get the new script and React
  Compiler; after that it restarts itself. Asked to check: does it feel faster, do warm-ups and added sets fit how he trains.

## Next session, start here
1. Ask RJ how the latest `live` build feels (speed; also with `--no-dev --minify`) and whether the sets /
   warm-ups setup fits. Fix what he reports first, pushing to `live`.
2. Keep going through his phone feedback: crashes and import problems before features.
3. Then pick next work with RJ from `docs/PLAN.md` → "Phase 1a · still to do" (rest timer, reminders, Excel
   export, plate calculator…), or start phase 1b (accounts and sync; RJ creates a free Supabase project first).
4. When RJ wants an APK for testers: merge `live` into `main`, bump `expo.version`, he publishes release `v0.1.x`.

## Open questions for RJ
See `docs/PRD.md` → Open questions (custom set as % of another set, comments on private accounts, Supabase tier,
account deletion flow).

## Gotchas
- Expo Go has its own data, separate from the installed APK; RJ needs to import his backup there too.
- See `CLAUDE.md` → Cloud-session constraints: Claude can't push tags, create releases or set secrets.
- A fresh clone has no `node_modules`: run `npm ci` before `tsc`/`eslint` (the tsconfig extends `expo/tsconfig.base`).
- The old Claude Doc spec is no longer updated; `docs/PRD.md` is the source of truth.
