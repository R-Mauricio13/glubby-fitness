# Handoff

Update this at the end of every session: what changed, where things stand, what to do next.

## Where things stand — 2026-12-10, afternoon (Toronto)

### Latest session (2026-12-10, local Claude Code on RJ's computer)
- Program cues show in the logger (exercise's own cue wins; a swapped-in exercise doesn't inherit the old one's, and a
  permanent swap clears the slot's cue). Review page shows volume and sets.
- Tab labels no longer clipped when the phone reports no bottom inset.
- Checks: tsc, eslint, web build, Playwright in Edge (import → workout → review → swap). Not yet seen on the phone.
- RJ's feedback: the app feels faster but still a bit clunky; he chose to move on for now.
- Rest timer designed with RJ (PRD, DECISIONS, PLAN).
- **Rest timer built** (`src/lib/restTimer.ts`, `src/components/RestBar.tsx`). Browser-tested in Edge: v1 → v2 database
  upgrade, start / ±15 / skip / clear, swiping, reopening the app, remembered lengths, sound switch saved.
  **Not tested on Android**: notifications, sound, the permission prompts and screen-off timing.
- **Plate calculator built** (`src/components/PlateCalc.tsx`), copied from the RJ Program web app, on every set plus
  "Use for all sets"; typed rest times; duration
  removed from the review page. Barbell exercises now default to a 20 kg bar in kg (was 45). Browser-tested, not on a phone.
- **Reminders built**. Scheduling rules checked with a script (days, skips, clock change), Profile screen and restore checked in
  the browser; actual delivery not tested on a phone.
- **Animation pass** (RJ asked for it before the next step): bottom sheets (`Sheet` in `ui.tsx`) slide up and can be dragged or
  flicked off the screen, from the header or from content at its top; switches and segmented pickers glide. The first version
  (RN `Animated`) felt rough on his phone, so it now uses Reanimated + Gesture Handler on the UI thread. Color themes moved into
  a sheet opened from a button in Profile. Browser-tested; ask RJ how the new version feels on the phone.
  RJ confirmed reminders switch on in Expo Go after the channel fix.
- RJ: the sheets are smooth now.
- **Excel export built** (Profile → Export to Excel): `src/lib/xlsx.ts` (writer, no library), `src/lib/excel.ts` (layout),
  `src/components/ExcelSheet.tsx`, `src/lib/shareFile.ts` (also used by the backup export). Files opened in real Excel on RJ's computer;
  the share step is not tested on a phone.
- RJ: Excel export is good.
- **Drag handles in Edit home** (`src/components/DragList.tsx`, reusable for short lists). Touch-tested in the browser, not on a phone.
  The program builder still uses arrows.
- **Exercise library is now 224** (database v3). `addMissingLibrary` in `schema.ts` adds built-ins a phone lacks, by name; it runs on
  upgrade and after a backup restore. To add more exercises later: extend `src/data/exercises.ts` and add a migration step that calls it.
- **Phase 1b built and connected to RJ's Supabase project** (`.env`, on `live`, not in an APK yet). Google is still off there (step 4 of `docs/SUPABASE.md`).
  - Database v4: triggers list changed rows in `sync_queue`; built-in exercises got fixed ids (`lib-…`); `settings.updated_at`.
  - `src/lib/sync.ts` (engine), `auth.ts`, `supabase.ts`, `src/app/account.tsx` (sign-in steps), `src/components/AccountCard.tsx`.
  - Tested in the browser with three "phones" against the real SQL in PGlite behind a small stand-in server: upgrade from v3, offline,
    edits both ways, restore while signed in, sign out, delete.
  - Tested in the browser against the real project with two throwaway accounts (since deleted): sign-up, first upload, sync both ways,
    taken username, accounts can't see or write each other's rows, delete account. **Not tested:** Google, password reset, a phone.
  - RJ's C: drive had 3.3 GB free: too little for Supabase's local Docker images.
- **Import fixed after RJ's feedback** ("doesn't really work well", no details): importing an RJ Program file twice used to double everything, gave
  no sign it was running and hid errors. `ImportSheet.tsx` now previews first; `importRJBackup` matches earlier imports by exact time.
  Doubles made before this fix stay until he erases and imports once. Ask whether that was the problem he saw.
- **Import on the phone, real cause**: RJ's file imports fine (6 workouts, 9 weigh-ins). Expo Go on Android can't read `expo-document-picker`'s cache copy
  (expo/expo#54988, "Missing 'READ' permission"; APKs aren't affected), so Android now reads the picked `content://` file directly. The browser
  tests replace this step, so it needs RJ's phone to confirm.
- RJ: import works on his phone now.
- **Phase 2, first version built** (follow, feed, kudos, private accounts, block): `supabase/migrations/0002…`, `src/lib/social.ts`, `src/components/Post.tsx`,
  `src/app/people.tsx`, `src/app/person/[id].tsx`, Feed tab, Friends' activity card. Social data is online only, with the last answer cached (`socialCache.ts`).
  Tested with three browser "phones" against the real SQL in PGlite. RJ ran 0002; the same test passes
  on the real project (throwaway accounts, deleted). Not tested on a phone.
- **Profile photo and bio built** (`src/lib/photos.ts`, `src/components/ProfileHead.tsx`, migration 0003 with the `avatars` storage bucket; new modules
  `expo-image-picker`, `expo-image-manipulator`, both in Expo Go). RJ ran 0003; the test passes on the real
  project (throwaway accounts, deleted). Choosing and cropping a photo on a phone is untested.
- **Friends' progress built** (migration 0004, run by RJ; its rules are checked on the real project with a throwaway account, deleted):
  change since last time on posts (`sinceLast` in `social.ts`), a post opens as a sheet with every set, `person/[id].tsx` has Workouts / Lifts / Body
  weight, friends row on Feed. `src/components/Lifts.tsx` and `WeighTrend` are shared with Progress and Home, so there's one chart of each kind.
  Your own posts open in Progress. Not tested on a phone.
- **Spacing pass**: `Screen` no longer adds status-bar room under a header, nor navigation-bar room above the tab bar (extra gaps only phones showed);
  `Rows` in `ui.tsx` draws lines between rows with even space; edges and number rows line up; Progress uses the same switch as Feed; the review page
  has one Finish button. Checked in browser screenshots, not on a phone.
- **Comments, reports, activity built** (migration 0005, **RJ still has to run it**; until then posts open without comments and the bell says it isn't
  switched on): `post/[id].tsx` (one page per post), `Comments.tsx`, `ReportSheet.tsx`, `ActivitySheet.tsx`, `lib/activity.ts` (the dot), `review.tsx` (admin).
  Admin: `update public.profiles set admin = true where handle = '…'`. Server rules and screens tested against the stand-in server only.
- **Weigh-ins for a past day and time, and editing** (`WeighSheet.tsx`, `WhenFields.tsx`; reminders use the same time fields). Browser-tested.
- **Test account `@test_friend`** on the real project (made 2026-12-10 for RJ to see example posts; he has the login), with a drawn photo, a bio, 4 posts, 16 older workouts and shared weigh-ins. Delete it before friends join.
- **Starting workouts**: `openWorkout.ts` (no double starts), one workout at a time, sheet on Train to finish or discard the open one.
- **Consistency card** is now a labelled five-week calendar (RJ: the 12-week square grid "doesn't make sense").
- **Erase all data** (`EraseSheet.tsx`, `eraseData` in `sync.ts`): signed in, rows become blank "deleted" markers so other phones drop them too.
- **Passwords**: change it in Profile → Manage; "Forgot password?" emails a link that opens `src/app/auth.tsx` (PKCE, same phone only).
  Tested against the real project except the reset email and its link, which only ran against the stand-in server.
- Restoring a backup now applies its unit and theme straight away.
- **0.2.0 APK built** from `d9636d3` (before accounts); RJ still has to try it.
- Discarded the stray `package-lock.json` edits (they blocked `live.mjs` from pulling). They come from `npm install` with
  RJ's npm 11.6.1, which drops `"peer": true` lines; the committed lockfile is now written by that version.

### Earlier session (2026-12-10, late morning)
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
- **0.2.0 merged to `main`** on 2026-12-10 at RJ's request (everything above); the push builds the APK. The release is not published yet:
  RJ tests the APK, then publishes `v0.2.0`.
- Released **v0.1.0** (on RJ's phone as an APK): https://github.com/R-Mauricio13/glubby-fitness/releases/tag/v0.1.0

### What RJ is testing
- The `live` branch in Expo Go. He must restart `live.mjs` once by hand (`--clear`) to get the new script and React
  Compiler; after that it restarts itself. Asked to check: does it feel faster, do warm-ups and added sets fit how he trains.

## Next session, start here
0. Ask RJ how the rest timer did on his phone: vibration, sound, and the alert with the screen off. Expo Go uses its own
   permissions, so judge screen-off timing in an APK.
1. Ask RJ how the latest `live` build feels (speed; also with `--no-dev --minify`) and whether the sets /
   warm-ups setup fits. Fix what he reports first, pushing to `live`.
2. Keep going through his phone feedback: crashes and import problems before features.
3. Then pick next work with RJ from `docs/PLAN.md` → "Phase 1a · still to do" (rest timer, reminders, Excel
   export, plate calculator…), or start phase 1b (accounts and sync; RJ creates a free Supabase project first).
4. When RJ wants an APK for testers: merge `live` into `main`, bump `expo.version`, he publishes release `v0.1.x`.

## Open questions for RJ
- Should feed posts still show workout duration, now that the review page doesn't?
See `docs/PRD.md` → Open questions (custom set as % of another set, comments on private accounts, Supabase tier,
account deletion flow).

## Gotchas
- Browser build only: after "+ Add exercise" in a quick workout the page stays on Add while the header says 1/2 (browser
  scroll anchoring). Check on the phone before treating it as a bug.
- `expo-notifications` logs a "not fully supported in Expo Go" warning on Android. Expected: only push is missing there.
- Expo Go for Android (SDK 58) fails every notification channel call with a `getClass()` null error (expo/expo#53907, open).
  `src/lib/channel.ts` then uses Expo's default channel, so **in Expo Go rest alerts with the app closed always make a sound**;
  vibrate-only and channel names need the APK to check.
- Importing a backup fails in the browser build ("That file isn’t a backup"): expo-file-system's `File` can't read there.
  For browser tests, patch the exported bundle to use `fetch(uri)`; phones aren't affected.
- Expo Go has its own data, separate from the installed APK; RJ needs to import his backup there too.
- See `CLAUDE.md` → Cloud-session constraints: Claude can't push tags, create releases or set secrets.
- A fresh clone has no `node_modules`: run `npm ci` before `tsc`/`eslint` (the tsconfig extends `expo/tsconfig.base`).
- The old Claude Doc spec is no longer updated; `docs/PRD.md` is the source of truth.
