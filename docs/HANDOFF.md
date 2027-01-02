# Handoff

Update this at the end of every session: what changed, where things stand, what to do next.

## Where things stand — 2027-01-02 (Toronto)

**In short:** 0.7.2 is out everywhere, all from one commit (936f8d7): the APK is attached to GitHub release `v0.7.2` (Latest; `v0.7.0` and
`v0.7.1` were never published, since 0.7.2 contains them), and the web app for iPhones is on GitHub Pages (sw version adb8b287e7e3). Database
updates 0001–0015 are live on the real project. `live` = `main` (apart from docs). Version rule: `x.Y.0` features, `x.y.Z` fixes (CLAUDE.md).
Most of 0.7.x has only been tested in a browser and Expo Go: RJ's time on a phone with the APK is what's missing.

### Latest session (2027-01-01, evening): 0.7.0 with four subagents
- Built by four agents (fixes + Train, saved workouts, cardio, themes + font), merged in `.claude/worktrees/integrate`; pushed to `live` and `main`
  (APK 0.7.0) and the web app published from the same commit. RJ ran `0014` and `0015` (checked live).
  - **Fixes:** lb/kg button converts in place (the page key had the unit in it); PC: wheel scrolls chip rows sideways, ← → / Shift+wheel turn workout
    pages (`lib/sideWheel.ts`); the unit on every chart value and title.
  - **Train:** active program hero card; **Saved workouts** (`program_days` under `program_id = 'saved'`, no programs row; v11, 0014; `saved/[id].tsx`,
    `SavedWorkouts.tsx`, shared `DayEditor.tsx` for program and saved days). **Warm-ups added in a workout**: today only / keep in the program or saved workout.
  - **Cardio** (v12, 0015): `muscle = 'cardio'`, segments are `session_sets` rows with `data` JSON, fields on `exercises.cardio`, logic in `lib/cardio.ts`,
    targets in the scheme, totals on posts (the feed sends raw segments), Progress Cardio tab, Excel Cardio tab.
  - **Themes** (v13): 6 dark + 6 light, old names mapped, Make your own (`ThemeSheet.tsx`, setting `theme_custom`), Saira Semi Condensed font.
- **0.7.1** (same day): the workout page bar follows the finger while swiping (Reanimated scroll handler), instead of jumping when the swipe ends.
- **0.7.2** (same day): chart labels in the app's font in browsers (they were the browser's serif); e1RM no longer shown anywhere (RJ: unnecessary),
  changes count in best-set weight (e1RM still picks each workout's best set).
  Also in 0.7.2: the font is back to the phone's own (RJ didn't like Saira Semi Condensed; package and loading removed).
- Phone steps: v11 saved, v12 cardio, v13 theme_custom (in that order). Old 0.6.0 APKs keep working (tested in PGlite: pushes without the new columns keep them).
- **Release:** RJ published `v0.7.2` at 3f8f871, then asked for the font change "as 0.7.2 overwritten": the release and tag were deleted and made again
  at 936f8d7 with the same notes (minus the font line); its APK `glubby-fitness-0.7.2-936f8d7.apk` is attached. The old-commit build was cancelled.
- **Integration worktree:** `.claude/worktrees/integrate` (branch `integrate`) has its `node_modules` junction pointing at the themes agent's worktree
  (`agent-a440e54969c2697c1`); repoint it to the main folder before deleting that worktree. The main folder's `node_modules` is current (`npm install` done).
- **Next for RJ:** try cardio, saved workouts, warm-ups in a workout, themes and Make your own on the phone (APK 0.7.2 and the iPhone web app).
- **Still open:** EAS Update yes/no; confirm before a swap drops logged sets; public-profile pins per machine; per-machine unit UI; switch on program
  sharing. Not built: a friend's cardio charts, copying own cardio fields with a program, removing a warm-up added in a workout (builder only).

### Latest session (2027-01-01, later): machines, units, APK 0.6.0
- Built with subagents, merged in `.claude/worktrees/integrate` (branch `integrate`), pushed to `live` and `main` (APK 0.6.0):
  - **Workout ✕** asks Keep / Finish now / Discard; Train's In progress card has **Discard workout**; Train days tappable with a filled ✓.
  - **Warm-ups** per row: % of the top set or a typed weight.
  - **Edit home on Android** showed no cards: `DragList` rows measured at once overwrote each other's heights (fixed, RJ confirmed in Expo Go).
  - **Machines** (phone v9, server 0012): machines inside an exercise, chosen per workout (last used by default), own note/plates/last time/Progress line,
    posts say "Leg press · Cybex". Not copied with programs. Public-profile pins still combine machines.
  - **Units per kind** (phone v10, server 0013): body weight and lifting units, per-exercise lb/kg button on its workout page, every set/weigh-in keeps its
    unit, converted everywhere. The server sends others' weights in the owner's lifting unit. 0013 replaces 0012's `sync_push` (always writes `unit`),
    `lift_sets` and `feed` (keeps the machines). RJ ran 0012 and 0013 (checked live).
- **Old APKs:** 0.5.0 keeps working: it doesn't send `machine_id` or `unit`, and the server keeps both (tested in PGlite). It shows a converted number
  with its own label for sets typed in the other unit (expected).
- **Gotcha:** building in a worktree whose `node_modules` is a junction reused Metro's cached routes from the main folder (old screens). Build with
  `--clear`, and start it from PowerShell: Git Bash gives Metro a `c:\C:\…` path and the clean build fails.
- **RJ must:** publish release `v0.6.0` (no dot after v) with the APK so the new-version card works; try machines and units on the phone.

### Side session (2027-01-01): send to a friend, saved workouts, own reminders — designed, not built
- RJ asked for: his own reminders on Home, sending a program or a day to a friend (with notice on their account), copying one day from a profile,
  and saved workouts to start like presets. Grilled; decisions in PRD, DECISIONS 2027-01-01 (with build notes) and a PLAN section. **RJ said to park it:
  nothing built.** Push notifications put off (they end Expo Go live testing). Other agents held phone v9/v10 and server 0012/0013 at the time.

### Latest session (2027-01-01, local, with subagents): RJ's iPhone list
- RJ's list (iPhone 12 Pro, Safari, on the published build from b8b783c, so before the 2026-12-22 fixes). **All on `live`; not published, not in an APK.**
  - **Checked the 2026-12-22 fixes in real WebKit** (Playwright, iPhone emulation; in-memory OPFS stand-in) and Edge with real touch: page bars follow swipes,
    sets add/remove, pages scroll, the picker stays above a simulated keyboard. Still broken in Edge: after adding an exercise the closing Modal focused
    "+ Add exercise" again, which scrolled back to Add. Fixed: `Sheet` (web only) lets go of a focused button as it opens (bb0fe08).
  - **Workout breakdown, delete, re-share:** new `src/app/session/[id].tsx` (from Feed → Your history; local data only, works signed out): every set,
    notes, change since last time, Delete workout (two taps), Remove from feed / Put on the feed. Edit sheet on your own post has Delete workout too.
    `repo.ts`: `deleteWorkout`, `shareSession`, `offFeed`, `getBreakdown`; `social.ts`: `putOnFeed` (asks the server whether the post exists; an admin-removed
    post or one from before you joined is refused). No server change: posts already leave out deleted sessions. Photo restore (`dropMissingPhoto`) untested.
  - **Snatch and Clean & Jerk** (quads, barbell; search "c&j", "olympic"). Library 226, phone database v8. An older APK shows them unnamed in a copied program.
  - **New-version card on Home** (`UpdateCard.tsx`, `lib/appUpdate.ts`): installed APK only; reads GitHub's latest release, links its APK, "Later" skips that version.
    Reaches people from 0.6.0 on (0.5.0 doesn't have it). Untested on a phone (web build hides it).
  - CLAUDE.md: iPhone and Android must never drift apart (RJ's rule).
- **Offered:** live updates for the APK with EAS Update (expo-updates, fingerprint runtime version; free up to 1,000 updating installs a month; RJ needs an expo.dev
  account, `eas init`, and an `EXPO_TOKEN` GitHub secret). Waiting for his answer.
- RJ ran `0011` (checked: the 7-argument `set_public_profile` exists). **RJ must:** switch on program sharing; delete the leftover test account
  `@zz_test_omaojv` (id `82b8eb56-405e-43a4-a6a9-d4ad48413bd1`): he said he did, but `find_people` still finds it; gave him the SQL again.
- **Full E2E run (4 subagents, RJ asked; he doesn't want this by default, only suggested when needed):** training offline (Edge + WebKit), accounts/sync/social
  on the real project (19 throwaway accounts, all deleted), web-app shell, Android parity (bundle builds, v6→v8 upgrade run under node:sqlite). All passed after fixes:
  build-site now clears Metro's cache and fails if a screen is missing from the bundle (it had dropped `session/[id]`); addresses outside `/app/` go to
  the profile page; switches/segments/chips use `aria-*` (VoiceOver); Train card shows the latest date for a day done twice; "AMRAP" not "AMRAP reps";
  "1 custom set". Web app published 2027-01-01 (sw 19c7f212f735), republished with these fixes.
- **Open question for RJ:** swapping an exercise after logging sets on it drops those sets without asking (by design, "a swap starts fresh"). Add a confirm?
- `app.json` version must become 0.6.0 before the next APK, or the new update card tells the new APK it's out of date.
- Gotcha: `serve-web.py dist` (COEP credentialless) loses the phone database on every reload in Edge; for persistence or sync tests use
  `build-site.mjs` + `serve-web.py site-build --pages`.
- Gotcha: a subagent worktree starts from `main`, not `live`: tell it to rebase onto `live`. After new routes, run `npx expo start` once to refresh
  `.expo/types` or tsc rejects the new path.

### Session before (2026-12-22, cloud): a friend's first try on an iPhone (web app)
- RJ's friend (iPhone, web app) couldn't add or remove sets, scroll, see what he typed, or copy RJ's program. **Fixed on `live`; not published, not in an APK:**
  - **Workout pages didn't scroll at all in a browser** (published since the web app went up): `pagingEnabled` wraps each page in a box that doesn't limit
    its height. Everything below the fold, "+ Add a set" included, was out of reach. Pages now have `flex: 1` on web.
  - Any set can be removed (×; a logged one asks first), not only added ones; the ones after it move up (`withoutSet`). Quick taps on add all count.
  - Keyboard in browsers: `src/lib/browserKeyboard.ts` (nothing handled it before). On Android the page no longer jumps back when the keyboard closes.
  - Sheets: in browsers only the top bar drags them, the content scrolls by itself. The exercise picker keeps its height while you type (`tall`).
  - A new exercise is shown right after adding it, and swiping between exercises updates the page number (browsers never reported the end of a swipe).
  - Program builder: − and + for sets and reps.
  - Sharing programs: **Followers or Anyone** (server `0011_programs_for_followers.sql`). RJ hadn't switched sharing on, which is why his friend saw nothing.
- Tested in Chrome with touch and a simulated keyboard, and 0011 in PGlite. **Not tested: a real iPhone** (WebKit can't be downloaded in the cloud sandbox), Android.
- **RJ must** run `0011`, then turn on Profile → Public profile → Programs, tick his program and save. Publish the web app with his yes.

### Session before (2026-12-21, cloud): copying programs
- Grilled, then **built on `live`** (PRD, DECISIONS 2026-12-21): Duplicate in the program builder; Copy program on profiles; a checklist of programs in
  Public profile; Report program and its review; several programs on the web page. Phone database v7 (`programs.source`), server `0010_copy_programs.sql`.
- Code: `copyProgram` / `duplicateProgram` in `repo.ts`, `cleanScheme` in `training.ts` (keeps a stranger's scheme within limits), `Programs` in `Overview.tsx`.
- Tested: all migrations 0001-0010 in PGlite (who sees what, cues hidden until saved, reports, removal, blocks, the 0.5.0 app's calls), and two browser
  "phones" against that SQL: tick, copy signed out, copy again, duplicate, sign up and sync, report, remove, web page. Against a server without 0010 profiles
  work as before, without copying. **Not tested:** a real phone, the real project.
- RJ ran `0010` (after `0007`, which had been missing). Site published with his yes (2026-12-21); checked live in Edge: profile page,
  app start (cross-origin isolated), `/app/u/glubtest`. Copying itself wasn't tried on the live site (no account there shares a program yet). Not in an APK.

### Session before (2026-12-20 to 21, local): web app published and tested live, wide screens, guest search
- **Published** with RJ's go-ahead: `gh-pages` at 9cd7f98 (profile page + app, built from `live` at 6d5f95b, so the sign-up flow below is in it).
  `https://r-mauricio13.github.io/glubby-fitness/app/` answers 200; service worker, manifest and icons are served.
- **Tested against the real site** (Playwright, iPhone 13 size): Edge passes everything (app flow, links, offline, second tab, a throwaway account with
  sync and a photo post, two-phone sign-up; accounts deleted). WebKit (Safari's engine) passes everything except the rest beep (its Windows build has
  no Web Audio): it starts cross-origin isolated under the service worker, imports, logs a workout, exports, loads a friend's photo, back arrow works.
- Gotcha for these tests: Windows WebKit keeps site storage outside the Playwright profile, so leftovers from a run break the next one ("bad digest",
  "cannot create file"). Clear the origin's storage first (`navigator.storage.getDirectory()` → remove every entry).
- **Wide screens:** in a computer or iPad browser the app stretched across the window; now a 480-wide centred column (`APP_MAX_WIDTH`/`useAppWidth` in `ui.tsx`; sheets and the workout pager follow). Phones unchanged. Republished (sw version b9dc684e9d16).
- **Search without an account** (RJ chose: guests too, every username, private ones show name and photo only): `0009_search_signed_out.sql`
  lets `find_people` answer signed out. The app's People screen searches for guests (Feed → Find people) and a result opens `/u/<name>`;
  the profile page has a Find someone box (focused when there's no `?u=`). RJ ran 0009 (2026-12-20), page published; tested on the live site (Edge: page and app; WebKit: page).
- RJ asked whether his phone can fall behind the web. Explained: data syncs on open, on coming back, a few seconds after a write and every
  minute while offline; the APK's features only change when he installs a new one. Two gaps: an app left open on screen doesn't pull until
  it's reopened or written to, and the same row edited on two devices before syncing keeps the later one. **Offered, not built:** a quiet pull
  every minute or two while the app is open (RJ hasn't answered).
- Still untested on a real iPhone. **RJ must** add `https://r-mauricio13.github.io/glubby-fitness/app/**` to Supabase → Authentication →
  URL Configuration → Redirect URLs (Google sign-in and reset links from the web app need it).

### Session before (2026-12-15, evening): signing up with data already on the phone
- RJ asked whether someone who used the app without an account keeps their data when they register. **They do, and did before:** a new account
  is empty, so `joinAccount('combine')` uploads everything. Proven with two browser "phones" against the real project (throwaway accounts, all deleted).
- **Made the flow say so** (`AccountCard.tsx`, `account.tsx`, `summaryText`/`agree` in `sync.ts`): signed out with data, Profile says what's on the
  phone and that it comes along, with Create an account (opens `/account?mode=up`) and Sign in; the sign-up, sign-in and username steps repeat it;
  afterwards a "You're all set" card says what was backed up (or that it uploads once there's a connection).
- **Fixed a data-loss trap:** signing in to an account that has data, from a phone with data not in any account, offered "Use my account's" first,
  which deletes the phone's. Now "Keep both" is first and "Use only my account's" needs a second tap and names what it deletes.
- Username step said "once the feed arrives": fixed.
- **Not in the 0.5.0 APK** (built just before); it's on `live` for Expo Go and in the published web app.

### Session before (2026-12-15 evening, cloud): 0.5.0 APK
- RJ asked for a new build. `live` fast-forwarded into `main` with `expo.version` 0.5.0 (swap lists, workout notes, profile link, web app fixes). RJ confirmed 0007 is run.
- Checks: tsc, eslint, web export. **RJ must** publish the GitHub release `v0.5.0` once the build is green (Claude can't create tags or releases).

### Earlier session (2026-12-15, local): iPhones through the browser
- **RJ decided: iPhone users use the web app for now** (free; any native iOS route needs Apple's $99/year). DECISIONS 2026-12-15, `docs/WEB-APP.md`.
- **Found: the web build never started on iPhones.** Safari doesn't support COEP `credentialless`, so no SharedArrayBuffer and a blank page (seen in WebKit).
- **Built (published 2026-12-20):** the app at `https://r-mauricio13.github.io/glubby-fitness/app/` (`scripts/build-site.mjs` builds it with the profile page;
  `site/app/sw.js` adds the headers and caches the app; `boot.js` starts it once isolated, one tab at a time). The profile page's iPhone button opens it.
- Web fixes: backup import in a browser (was "That file isn't a backup"), exports use the share sheet on phones, rest timer beeps on web (Web Audio),
  reminders card hidden on web, email links include `/glubby-fitness/app`, Add to Home Screen card on Home (iPhone Safari tab only),
  database failure screen instead of a blank page, `navigator.storage.persist()`.
- For every platform: screens opened from a link (profile link, reset email) now have the tabs under them, so the back arrow leads into the app
  (`unstable_settings.anchor`); first start adds the 224 built-in exercises in one statement (12.6 s → 2.4 s in WebKit; rows checked identical).
- Tested (Playwright, iPhone 13 size): Edge against a GitHub-Pages-like server (`serve-web.py site-build --pages`): import, workout, rest beep,
  review, Progress, weigh-in, both exports, sheet drag, offline start, second tab, update to a new version, friend's photo, profile page → app,
  back arrow, and a throwaway account (sign-up, sync, post with photo shown in the feed, deleted; checked gone). WebKit: the same except
  what its Windows build lacks (file handles: stand-in used; Web Audio). Its import takes 12 s (Edge 0.9 s): time it on a real iPhone.
- **RJ must:** add `https://r-mauricio13.github.io/glubby-fitness/app/**` to
  Supabase → Authentication → URL Configuration → Redirect URLs, then try it on an iPhone (list in PLAN).

### Session before (2026-12-14 to 15, local)
- **RJ ran `0008` and switched on Pages.** Checked live: the page loads at the link with the real key, `public_profile` answers without an account, and setting switches without one is refused.
  Whether he ran `0007` is still unconfirmed.
- **The Public profile card didn't show on RJ's phone** (signed in as `@glubtest`, username saved, nothing between the account card and Units).
  The live server's bundle, fetched at his phone's address (`10.0.0.129:8081`), contains it, so his Expo Go was on an older copy.
  Told him: gear → Reload, look for "Android Bundled" in the server window, else Expo Go Settings → Clear cache and rescan (not "Recently opened"). **Not yet confirmed.**
  Also fixed on the way (`9142265`): if a signed-in phone has no saved username, `AccountCard` fetches it so the card still shows.
- Production mode (`live.mjs --no-dev --minify`) doesn't push reloads to the phone: after a push, RJ must reload by hand.
- RJ forgot his password; Claude gave him SQL to set it in the Supabase SQL editor (`update auth.users set encrypted_password = extensions.crypt(...)`).
- **Profile link and public overview built** (grilled; PRD + DECISIONS 2026-12-14). Link: `https://r-mauricio13.github.io/glubby-fitness/?u=<username>`.
  - Server `supabase/migrations/0008_public_profile.sql` (**RJ must run it**): switches, headline, pins on `profiles`; `public_profile(who)` works without an account;
    `set_public_profile`; reports and removal cover the headline. Tested in PGlite against all migrations 0001–0008: all off = username only, notes never leak,
    blocked viewers get nothing, anon can't change settings, removal clears the headline. Built-in exercises come back by id with no name: the app and page name them.
  - App: `PublicProfileCard.tsx` (in Profile under the account card: Share profile link, switches, headline, pin up to 3 lifts, Save), `Overview.tsx`
    (top of `person/[id]`, which also gets Share profile), `src/app/u/[handle].tsx` (link target; signed out: overview + Sign in, then the profile).
  - Web page `site/index.html`, built by `scripts/build-site.mjs` (fills in the public key and built-in names) into `site-build/`; `--publish` force-pushes it to `gh-pages`.
    **RJ must switch on Pages** (`docs/SUPABASE.md`, profile link step 2). Checked with a stubbed answer: Android (Open in the app = `glubby://u/<username>`), iPhone (no
    Open button), unknown username, a headline with HTML shows as text.
  - Not tested: the signed-in settings card and Share sheet (need 0008 on the real project and a phone), and "Open in the app" from the page (APK only: Expo Go uses `exp://`).
- **Swap lists per program slot** (RJ asked; grilled, see DECISIONS 2026-12-14). The web app had a hand-picked list per slot and the import dropped it.
  Phone database v6: `program_exercises.swaps` (JSON exercise ids), filled for the RJ Program by `fillRJSwaps` in `schema.ts` (lists in `src/data/rjProgram.ts`);
  it also runs after an import, a restore and a sync that brought rows. `src/components/SwapSheet.tsx`: the list in a workout (`SwapSheet`) and its editor
  (`SwapListSheet`, also behind "Swap list · N" in the builder). A library pick can join the list (switch, on by default). Quick workouts keep the library.
- **Note for today** per exercise in a workout (`session_exercises.note`): end of the exercise page, "Last time: …" next time, the review page, Progress rows, Excel "Notes" column.
  A swap clears it, like the sets. Social functions name their columns, so it never reaches the feed.
- **RJ must run `supabase/migrations/0007_swaps_and_session_notes.sql`** (`docs/SUPABASE.md`); until then both stay on the phone that made them.
- Caveat: an older app (the 0.4.0 APK) that edits a program slot or a workout exercise sends the row without these columns, which blanks them on the server for that row.
  Update both apps before relying on sync for them.
- RJ on his phone (Expo Go, dev mode): page changes and swapping lag a lot; he wants it very smooth. Swap list is now one query, loaded for the current page
  before Swap is tapped; `getSessionFull` is 3 queries instead of 2 per exercise. Live server restarted with `--no-dev --minify` (APK-like JS speed) to see what's
  left; ask him which screens still lag in that mode before guessing further.
- Checks: tsc, eslint, web build, Playwright in Edge with RJ's real backup: lists filled (Upper 1 Lats shows Seated lat row + 9), swap from list, from the library
  with the switch, list editor, note on review, "Last time", Progress, Excel. The v5 → v6 upgrade itself wasn't run (a browser starts fresh), only the fill it calls. Not on a phone.

### Session before (2026-12-11, local)
- RJ tried 0.3.0: the keyboard covered the box he was typing in, everywhere. **Fixed on `live` and confirmed on his phone in Expo Go; not in an APK yet**:
  `KeyboardScroll` (used by `Screen` and the workout pages) scrolls to the box; `Sheet` sits on top of the keyboard. New dependency
  `react-native-keyboard-controller`, `KeyboardProvider` in `_layout.tsx`. The browser has no on-screen keyboard, so only layout was checked there.
- QR code dropped.
- **Photo on posts built** (`src/lib/postPhotos.ts`, `src/components/PostPhoto.tsx`, migration 0006, phone database v5). RJ ran 0006.
  A chosen photo waits in `photo_queue` on the phone and a sync uploads it; which photo belongs to which post is kept only on the server.
  Files of posts that are gone are deleted by the next sync that sends something (`tidyPhotos`).
  Its rules pass on the real project (throwaway accounts, deleted). The app's flow was tested against the same SQL in PGlite (rules, and two browser "phones": offline, replace, remove, off the feed, delete account).
- **RJ on his phone: posted photos showed as an empty grey box, and there was a gap above the back arrow.** Both fixed, **confirmed on his phone in Expo Go**:
  - Photos load through a link the server signs for an hour (`photoLink`), not with login headers. The exact cause on Android was never seen in a log;
    a photo that fails now says so and logs the reason (`Photo:` in the terminal). Signed links pass on the real project and in the browser.
  - `src/components/TopBar.tsx` replaces Android's built-in header, which added status-bar room a second time in Expo Go.
- The camera is untested. Android closing the app behind the camera is handled (`recoverPhoto`) but never seen happen.

### Earlier session (2026-12-10 to 11, local Claude Code on RJ's computer)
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
  change since last time on posts (`sinceLast` in `social.ts`), a post opens with every set, `person/[id].tsx` has Workouts / Lifts / Body
  weight, friends row on Feed. `src/components/Lifts.tsx` and `WeighTrend` are shared with Progress and Home, so there's one chart of each kind.
  Your own posts open in Progress. Not tested on a phone.
- **Spacing pass**: `Screen` no longer adds status-bar room under a header, nor navigation-bar room above the tab bar (extra gaps only phones showed);
  `Rows` in `ui.tsx` draws lines between rows with even space; edges and number rows line up; Progress uses the same switch as Feed; the review page
  has one Finish button. Checked in browser screenshots, not on a phone.
- **Comments, reports, activity built** (migration 0005, run by RJ; its rules pass on the real project with throwaway accounts, deleted):
  `post/[id].tsx` (one page per post), `Comments.tsx`, `ReportSheet.tsx`, `ActivitySheet.tsx`, `lib/activity.ts` (the dot), `review.tsx` (admin).
  Deciding on a report as admin was only tested against the stand-in server. **Unknown:** whether RJ made himself admin (`docs/SUPABASE.md`).
- **Empty bar on top of friends' profiles** (RJ noticed): the header now shows the username.
- **Weigh-ins for a past day and time, and editing** (`WeighSheet.tsx`, `WhenFields.tsx`; reminders use the same time fields). Browser-tested.
- **Test account `@test_friend`** on the real project (made 2026-12-10 for RJ to see example posts; he has the login), with a drawn photo, a bio, 4 posts, 16 older workouts and shared weigh-ins. Delete it before friends join.
- **Starting workouts**: `openWorkout.ts` (no double starts), one workout at a time, sheet on Train to finish or discard the open one.
- **Consistency card** is now a labelled five-week calendar (RJ: the 12-week square grid "doesn't make sense").
- **Erase all data** (`EraseSheet.tsx`, `eraseData` in `sync.ts`): signed in, rows become blank "deleted" markers so other phones drop them too.
- **Passwords**: change it in Profile → Manage; "Forgot password?" emails a link that opens `src/app/auth.tsx` (PKCE, same phone only).
  Tested against the real project except the reset email and its link, which only ran against the stand-in server.
- Restoring a backup now applies its unit and theme straight away.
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
- **0.3.0 APK built** from `00a052d` at RJ's request (`main`, 2026-12-11), the first one with accounts, sync and the feed:
  https://github.com/R-Mauricio13/glubby-fitness/actions/runs/48677945216 → Artifacts → `glubby-fitness-apk`. Not tried on a phone yet.
- **0.4.0 APK built** from `d2555c6` (`main`, 2026-12-11): keyboard fix, photos on posts, own header bar.
  https://github.com/R-Mauricio13/glubby-fitness/actions/runs/48843064715 → Artifacts → `glubby-fitness-apk`. Not tried on a phone yet.
  The first 0.4.0 build (`1c836d6`) was cancelled because of the grey photos and the header gap.
- No release is published for 0.2.0 or 0.3.0. If 0.3.0 works, RJ publishes `v0.3.0` (that builds again and attaches the APK).
- Released **v0.1.0**: https://github.com/R-Mauricio13/glubby-fitness/releases/tag/v0.1.0

### What RJ is testing
- The 0.4.0 APK, and the `live` branch in Expo Go. They keep separate data; signing in to the same account syncs both.

## Next session, start here
00. Ask RJ about EAS Update for the APK (see the latest session). If yes, set it up before building 0.6.0.
0. Did RJ run `0011` and share his program? Is the web app published with the 2026-12-22 fixes? Ask how it runs on his friend's iPhone: scrolling a workout
   and the exercise list, the keyboard over the last set, adding and removing sets, copying the program.
1. Ask RJ how copying went on his phone (Expo Go on `live`): Duplicate, ticking programs in Public profile, Copy program from a
   second account or signed out, "Make it your active program?". Fix what he finds.
2. With his yes: build a 0.6.0 APK (`expo.version`, then `live` → `main`).
   Remind him the release tag is `v0.6.0`, without a dot after the v.
3. Ask how the 0.5.0 APK is. Never checked on a phone:
   - updating over the older app keeps its workouts; signing in; syncing; registering on a phone that already has workouts
   - swap lists and notes for today; the Public profile card, and his link opened from WhatsApp and a desktop browser
   - post photos: the camera, adding one through Edit, finishing a workout with no signal; choosing and cropping a profile photo
   - rest timer with the screen off, vibrate-only, and reminders arriving (only an APK can show these properly)
   - Excel export and backup through the share sheet
4. iPhone web app: did he add the Supabase redirect URL (`docs/WEB-APP.md`)? How does it run on an iPhone: Add to Home Screen, a workout with the rest
   timer, typing, the notch, export, sign in?
5. Ask whether he wants the app to pull changes every minute or two while it's open. If yes: an interval in `watchSync` (`sync.ts`), only while active and signed in.
6. Ask whether he made himself admin, then have him report something from `@test_friend` and decide on it in the review list.
7. Ask him to try a password reset (the real email and link are untested) and to set up Google sign-in (`docs/SUPABASE.md`, step 4).
8. Before friends join: delete `@test_friend`, and connect an email service (SMTP) so their password resets arrive.

## Open questions for RJ
See `docs/PRD.md` → Open questions (custom set as % of another set, comments on private accounts, Supabase tier,
account deletion flow).

## Gotchas
- Browser tests of server features in the cloud sandbox: Supabase is unreachable, so run the migrations in PGlite behind a small local server (stub the `auth` and
  `storage` schemas) and build with `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:<port>` in front of `expo export` (it overrides `.env`; add `--clear`).
  Chrome is at `/usr/bin/google-chrome`; it needs `--disable-features=LocalNetworkAccessChecks` to call that server.
- Web app tests: Playwright's Windows WebKit has no OPFS file handles (`NotSupportedError`) and no Web Audio, and its throwaway contexts can't open
  OPFS at all. Use `launchPersistentContext` and the in-memory stand-in described in `docs/WEB-APP.md`; Edge (`channel: 'msedge'`) runs the real thing.
- Git Bash rewrites env values that look like paths (`GLUBBY_WEB_BASE=/glubby-fitness/app` became `C:/Program Files/Git/...` in a shell command).
  `build-site.mjs` sets it inside Node, so builds are fine; don't set it by hand from Git Bash.
- Edge screenshots sometimes time out right after a build finished (machine busy); rerunning passed every time, and the page kept answering.
- Browser build only: after "+ Add exercise" in a quick workout the page stays on Add while the header says 1/2 (browser
  scroll anchoring). Check on the phone before treating it as a bug.
- `expo-notifications` logs a "not fully supported in Expo Go" warning on Android. Expected: only push is missing there.
- Expo Go for Android (SDK 58) fails every notification channel call with a `getClass()` null error (expo/expo#53907, open).
  `src/lib/channel.ts` then uses Expo's default channel, so **in Expo Go rest alerts with the app closed always make a sound**;
  vibrate-only and channel names need the APK to check.
- Importing a backup fails in the browser build ("That file isn’t a backup"): expo-file-system's `File` can't read there.
  For browser tests, patch the exported bundle to use `fetch(uri)`; phones aren't affected.
- In Expo Go the app already starts below the status bar, but Android's built-in stack header adds that room again. Screens with a back arrow
  use `TopBar.tsx` on Android instead; don't switch back to the built-in one.
- Post photos load with signed links, not login headers (those showed a grey box on Android). Links are kept for 55 min in `socialCache`.
- Expo Go has its own data, separate from the installed APK; RJ needs to import his backup there too.
- See `CLAUDE.md` → Cloud-session constraints: Claude can't push tags, create releases or set secrets.
- A fresh clone has no `node_modules`: run `npm ci` before `tsc`/`eslint` (the tsconfig extends `expo/tsconfig.base`).
- The old Claude Doc spec is no longer updated; `docs/PRD.md` is the source of truth.
