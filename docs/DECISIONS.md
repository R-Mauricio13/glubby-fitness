# Decisions

Why things are the way they are. Each line records what was chosen in a grilling session and the reason.
Add new decisions at the bottom of the right section with the date; never silently reverse one — note what changed.

## 2026-12-09 · Grilling session: taking the RJ Program to a public app

### Foundations
- **Expo (React Native)** over Capacitor, Flutter or native Kotlin: one codebase for Android now and iOS later, native feel, on-device SQLite.
- **Supabase** over Firebase or PocketBase: free tier, Postgres for stats queries, row-level privacy rules, open source (no lock-in).
- **GitHub Releases first, Play Store later**: free sideloaded APK for the friends beta; Play Store ($25) once stable.
- **Latest edit wins per item** for offline conflicts: simple and predictable; logs rarely conflict.
- **Offline-first**: the phone's database is the source of truth; the server is a sync target. Resolves "standalone APK" vs "social feed".

### Accounts and social
- Sign-in: **Google + email/password**.
- Privacy: **public by default, private option** with follower approval.
- Posting: **auto-post finished workouts**, with a per-workout Share to feed switch and caption.
- Post content: **exercises + top sets, summary stats, optional photo + caption**. PR badges not chosen for posts.
- Reactions: **kudos + comments**.
- Weigh-ins: **private by default, opt-in to share full details** (numbers and chart), as in the web app's Weigh-in tab.
- Finding people: **username search, profile link / QR code** (no contacts, no suggestions).
- Safety: **block + report + admin review** (needed for Play Store apps with user posts).

### Home and navigation
- Home customization: **card list with on/off + reorder**.
- Cards: weigh-in trend (always on by default), quick weigh-in, next session/resume, streak + consistency, strength movers, friends' activity.
  Not chosen: body measurements/photos, weekly volume by muscle, muscle heatmap (on the later list).
- Default on (2026-12-09, second round): weigh-in trend, quick weigh-in, next session, streak.
- Tabs: **Feed · Train · Home · Progress · Profile**, Home in the center.

### Programs and workouts
- Builder: **days → fixed exercises** (not per-slot variation lists like the RJ Program).
- Schemes: **top set + backdown %, straight sets, and custom** ("let people decide themselves").
- Schedule: **both rotation and fixed weekdays; the user picks**.
- Exercises: **built-in library (~200, muscle + equipment tags) + custom**.
- Swaps: **one-time swap from library or custom exercises**, with an option to make it permanent.
- Units: **lb/kg picked at signup**, changeable in settings.

### Carried over and new
- Keep: plate calculator + plate visuals, warm-up calculator, 12 themes, Excel export (one consistent template generated from each user's program).
- New in v1: rest timer, reminders.
- RJ's data: **imported into his account** from the web app's backup.
- Watch: **Wear OS companion right after v1** (phone runs the workout; watch shows current exercise, steppers, Submit → next, rest timer).
  Needs a separate native Kotlin app because Expo can't build watch apps.
- Rollout: **phases** (core → social → watch → stores).

### Name
- Working name "Chaddify" (2026-12-09) → **Glubby Fitness** (2026-12-10). Android package `app.glubbyfitness`.
  The signing key alias stayed `chaddify`.

## 2026-12-09 · Build setup
- APKs build in **GitHub Actions** (public repo = free minutes), not EAS, so there's no Expo account dependency.
- Release signing via a config plugin reading env vars, so `android/` stays generated (Continuous Native Generation).
- Builds target `arm64-v8a` and `armeabi-v7a` only (real phones), roughly halving build time.

## 2026-12-10 · Repo and workflow
- **`docs/PRD.md` is the source of truth** for the spec, not the Claude Doc, so any session working in the repo can read and update it.
- **Releases are published by RJ** on GitHub (Claude's sandbox can't create tags or releases); the workflow attaches the APK on `release: published`.
- **Docs-only pushes skip the APK build** (`paths-ignore`) to save ~18 minutes of CI per docs change.
- **Live testing uses Expo Go, not a dev build** (2026-12-10): every native module the app uses ships in Expo Go, so
  no build is needed. The dev server runs on RJ's computer (Claude's sandbox can't be reached from his phone);
  `scripts/live.mjs` pulls the `live` branch every 8 s so Claude's pushes reach the phone in seconds.
  If we add a native library Expo Go lacks, switch to a dev build (`expo-dev-client`, separate package id) built once in Actions.
- **Day-to-day work goes to the `live` branch**; `main` gets merged only when RJ wants an APK (pushing to main builds one).

## 2026-12-10 · Rest timer (grilling session)
- **Started by hand with a Start button**, not when a set is logged (changes the first PRD): sets save as you type and
  have no "done" moment, and RJ preferred this over a check per set or an automatic start.
- **Start lives in a bar above Back / Next that's always there on exercise pages**: same spot every time, in thumb reach.
- **Each exercise remembers its last length**; 2:00 until it's first adjusted. Nothing to set up in the program builder.
- **At zero**: always vibrate; sound is a switch in Profile. The bar counts up ("Rest over · +0:20") until dismissed.
- **Exact-alarm permission is asked for on the first timer**, with the reason. Android 14+ denies it by default, and
  without it screen-off alerts can be late. If declined, the timer still works.
- **`expo-notifications`, local notifications only**: still available in Expo Go on Android (only push was removed).
- **Exact lengths can be typed** (tap the time), besides ±15 s. RJ asked for this; the default stays 2:00.

## 2026-12-10 · Reminders (grilling session)
- **Rotation programs use reminder days the user picks**; weekday programs use their own days. The reminder names the workout.
- **One time for all workout days**; weigh-in reminders are **daily** at their own time.
- **Off by default, set up in Profile**: Android's permission prompt only appears when one is switched on.
- **Scheduled 14 days ahead and rebuilt on app open and after writes** (not repeating notifications), so a reminder can be
  skipped once you've trained or weighed in. Side effect: they stop after two weeks without opening the app.
- Reminder settings stay with the phone: not in backups, and kept on restore, because the permission is per phone.

## 2026-12-10 · Plate calculator and review page (RJ)
- **Plate calculator copies the RJ Program web app**: tap plates to load a drawn bar, tap one on the bar to remove it.
  Plates are drawn wider than on the web so they're easy to hit.
- **Every set gets it the same way** (RJ: "universal for every set"): a Plates button on each set, tied to the exercise's
  Plates switch, and "Use for all sets" for the sets without reps. Not offered for top + backdown: the backdown follows the top set.
- **The plates you loaded are kept per weight** (`plate_setup.used`, last 12 loads) and drawn when they match the weight, instead of the fewest plates.
- **No workout duration on the review page**: RJ doesn't need it. Volume and sets stay. Whether feed posts still show
  duration (PRD → Post content) is open.

## 2026-12-10 · Accounts and sync (RJ)
- **Signing in is optional**: nobody is stuck at a login screen without signal. Needed later for the feed.
- **Email and Google both now; Google through a browser page** so live testing stays in Expo Go. Native one-tap needs a dev build: later.
- **Signing out removes the data from the phone** after uploading it, so two people on one phone don't mix workouts.
- **No email confirmation during the beta**: Supabase's built-in email only sends a few messages an hour.
- Built with two server functions (`sync_push`, `sync_pull`) rather than table upserts: "latest edit wins" is decided on the server,
  and a server counter, not phone clocks, says what's new.
- **Built-in exercises have fixed ids** (`lib-…`) so the same exercise is the same row on every phone.
- Password reset uses the **link** in Supabase's standard email instead of a code: the message can't be edited without an email service.
- RJ asked for a way to wipe his data: **Erase all data** keeps the login, username, units and theme, and needs a connection when signed in.
- Importing an RJ Program backup again **adds only what's new**; restoring a Glubby Fitness backup still replaces everything, after asking.

## 2026-12-10 · Excel export (RJ)
- **Weight and reps in separate columns**, so they stay numbers; "Top set" / "Backdown" names when a whole day uses that layout.
- **One training block per file**, starting on the current one. Weeks not trained yet are shown blank, to print and fill in.
- **Extra tabs: quick workouts and weigh-ins**, all of them, whichever block is chosen.
- Built with our own small `.xlsx` writer (from the RJ Program web app) instead of a library: nothing to install, small app.

## 2026-12-10 · Sets, warm-ups and speed (RJ, after first phone run)
- **Warm-ups are per exercise and off by default**, any scheme; a % of the first working set × reps. Old schemes
  without a `warmups` field keep 50/80 on top + backdown so imported RJ Program data doesn't change.
- **New exercises default to 3 × 10 straight sets** (was top + backdown for barbell work). Not everyone trains that way.
- **"+ Add a set" in the logger is for that workout only** (`extra` on the session's scheme copy); the program is unchanged.
- **Speed**: writes bump an external data version that only `useData` listens to; hidden screens catch up on focus.
  React Compiler is on (`experiments.reactCompiler`).

## 2026-12-10 · Feed (RJ)
- First version: **follow, feed, kudos** (plus private accounts and block). Comments, reports, photos, QR and weigh-in sharing later.
- Old workouts: **only new ones post**. The server enforces it: after `profiles.posts_from`, and never imports (they start and end at the same moment).
- **No duration** on posts, as on the review page.
- Profile page: **just their posts**, with name and counts.
- Posts aren't a separate table: the server builds them from the synced workout, so edits, erasing and un-sharing need no extra step.
- Train: RJ found "Resume quick workout" next to "Resume workout" confusing (same workout). Now one resume button and a small **Start new workout**.

## 2026-12-10 · Friends' progress (RJ)
- Posts show the **change since last time**: more weight is green whatever the reps did; same weight with more reps is green; everything else is
  grey, never red. It compares with the last workout that had the exercise. This is not a PR badge (still on the later list).
- Profiles gain **Lifts**, replacing "just their posts". Charts use **every workout except Share off**, so old and imported ones count there
  although they never post. Visible to **the same people as the posts**.
- Weigh-ins: off by default, **followers only** once switched on, also on public accounts (as decided in the spec).
- **No duplicate pages** (RJ): a post opens as a sheet, its exercises open the one lift chart (a friend's on their profile, your own in Progress).
- Weigh-ins can be logged for a **past day and time**, never a future one.

## 2026-12-10 · Comments, reports, activity (RJ)
- **Anyone who can see a post can comment**, as with kudos. Comments can be turned off **per post**; that hides earlier ones too.
- A report **hides it for the reporter only**; everyone else still sees it until RJ removes or keeps it. No automatic hiding, so a group can't misuse it.
- New comments, kudos and followers: **a dot on Feed and a list behind a bell**, since phone notifications aren't possible in Expo Go.
- A post now opens as **a page** instead of a sheet, so every set, kudos and comments are in one place and the list can link to it.
- Admin is a column only the database can change. A removed photo or bio only goes if it's still the reported one. At most 30 comments per 10 minutes.
- A profile's username is the page title, not repeated in the card (RJ: the empty title bar looked awkward).

## 2026-12-11 · Keyboard, QR code (RJ)
- **No QR code** for profiles: RJ dropped it (it was chosen on 2026-12-09). Username search stays.
- **Keyboard handling uses `react-native-keyboard-controller`**: Android draws the app behind the keyboard, so nothing resizes by itself. React Native's
  own `KeyboardAvoidingView` only hears about the keyboard from the main window, not a sheet's. Expo recommends this library and lists it as included in Expo Go.

## 2026-12-11 · Photo on posts (grilling session)
- **One photo, any shape**: quickest to pick and lightest on the free storage.
- **Camera or library, on the review page or later from Edit**: you may only think of it after finishing. Needs camera permission, asked for on first use.
- **Only people who can see the post can load the photo**, checked by the server, unlike profile photos: private accounts and blocks must cover it.
  Supabase's cache keeps a photo per login for up to an hour, so someone who already loaded it can load it again for that long after being
  blocked or after it's deleted. Accepted: they've already seen it. Anyone who hadn't loaded it is refused at once.
- **Loaded through a signed link that works for an hour**: loading with login headers left a grey box on RJ's phone. The server signs one only for people who may
  see the post. Whoever has the link can open the photo until it runs out, also without an account; the app never shows the link.
- **Kept small to fit the free plan** (1 GB of files, 5 GB of downloads a month): 1440 px on the longest side, under about 350 KB; RJ asked about this.
- **No signal: post now, photo follows.** It waits on the phone and uploads with a later sync, in line with offline-first.

## 2026-12-14 · Swap lists and notes for today (grilling session)
- **A hand-picked swap list per program slot**, like the web app (which had one per slot; the import used to drop them). Upper 1 and Upper 2 can
  differ for the same muscle. Stored on `program_exercises.swaps` (exercise ids, synced). The current exercise always shows; a permanent swap keeps the old one on the list.
  This reverses "no per-slot variation lists" (2026-12-09 spec): RJ wants focused choices over the whole library.
- **Swap opens the list first**, with last weight × reps per option, then "Browse all exercises". A pick from the full library joins the list
  through a switch, on by default. Quick workouts have no slot, so they keep the library.
- **The imported RJ Program fills its lists by itself** on update, from the web app's lists; slots whose list was ever edited are left alone (empty counts as edited).
- **Note for today** is a new field on the workout's exercise (`session_exercises.note`), separate from the lasting machine note. At the end of the page,
  saved as you type. Shown on the review page, next time ("Last time: …"), in Progress and in the Excel export. Never posted.

## 2026-12-14 · Profile link and public overview (grilling session)
- **An https link to a page on GitHub Pages**: chat apps only make https links tappable, and Pages is free. A verified app link needs a domain; maybe later.
  Usernames can't change, so the link uses the username. Chat link previews show a generic card: a static page can't make one per person.
- **A public overview**, shown to anyone with the link (no account) on the page and in the app when signed out. RJ asked for "feats they're proud of,
  progress on weigh-ins or lifts, their current program". This loosens "profiles need an account" and "weigh-ins followers only" **only for what each
  person switches on**; everything is off by default, so nobody's data goes public until they choose.
- Feats = **up to 3 pinned lifts plus a headline**, picked by the person, not worked out by the app. Pinned lifts use the same workouts as friends' lifts
  (Share to feed on). No "all lifts" switch: the full list stays with followers.
- Body weight on the overview is **the full chart with numbers** (RJ chose this over change-only). Separate from the followers-only weigh-in switch.
- Program: **days, exercises and sets × reps, no weights**, the active one only.
- The overview also tops **the in-app profile** for signed-in people, one set of switches everywhere.
- Share from **your own profile and friends' pages**. Signed out in the app: the overview, then Sign in and on to the profile.

## 2026-12-15 · iPhones use the web app for now (RJ)
- **iOS through the browser, not the App Store**, for now: RJ wants iPhone users in for free. Every native route needs Apple's
  $99/year developer account (App Store, TestFlight); free sideloading expires after 7 days. The same Expo code already builds for the web.
- **Hosted on GitHub Pages at `/glubby-fitness/app/`**, next to the profile page: free and already set up. Pages can't send headers, so a
  service worker (`site/app/sw.js`) adds the cross-origin isolation the phone database needs, and caches the app so it opens with no signal.
- **COEP `require-corp`, not `credentialless`**: Safari doesn't support `credentialless`, so with it SharedArrayBuffer is missing and
  the app never starts on an iPhone (checked in WebKit: blank page). Images from Supabase are fetched in CORS mode by the service worker.
- **What the web app can't do on an iPhone**: workout and weigh-in reminders (no scheduled notifications on the web; the card is hidden),
  vibration, and the rest-timer alert while the app is in the background (it beeps only while open). Push would need a server: not decided.
- **One tab at a time** (the database files can be open in only one); a second tab waits and starts when the first closes.
- Android stays on the APK. Phase 4 (App Store) is still the plan once iPhone users stick around and $99/year is worth it.

## 2026-12-15 · Registering with data on the phone (RJ asked)
- What's on the phone always goes into a new account (it already did); the app now says so before and after, with counts.
- When both the account and the phone have data, **Keep both** is the first choice: the phone's data isn't backed up anywhere at that point,
  so replacing it is the only way to lose workouts. Replacing needs a second tap and names what it deletes.

## 2026-12-20 · Web app on wide screens (RJ asked)
- In a computer or iPad browser the app is a **480-wide centred column** with a line each side, not stretched across the window.
  Phones and the Android app are unchanged. Sheets and the workout pager use the same width (`useAppWidth`).

## 2026-12-20 · Search people without an account (RJ)
- **Guests can search too**: on the profile link page and in the app signed out. RJ chose **every username**, not only people with a
  public overview: results show the username, photo and "Private account"; opening one shows the public overview as before.
- Same function as signed in (`find_people`, `0009` grants it to `anon`): prefix match, 20 results, blocked people left out when signed in.

## 2026-12-21 · Copying a program (grilling session)
- **Anyone who can see a program can copy it**, signed in or not. No separate "allow copying" switch: what shows could be retyped anyway.
- **The owner ticks which programs show** (RJ chose any program over only the current one), in Public profile under the existing switch.
  This replaces "the active one only" (2026-12-14).
- **Only ticked programs show**, so making another program current never publishes it.
- **Schedule, weeks, swap lists and cues come along.** Weights, machine notes and program notes don't.
- **People who already have the switch on** keep their current program showing, but cues and swap lists stay hidden until they save the
  updated card: they agreed to names and sets, not to cues.
- **Custom exercises**: matched by name with the copier's library, otherwise added.
- **A copy is independent.** It opens and asks before becoming current. "From @username" shows only to the copier.
- **Each shared program can be reported** by itself (planned as part of the profile report; built separately so removing one program doesn't
  take the photo, bio and other programs with it). Removing hides it from the profile for good; the owner keeps it on their phone.
- With no active program, a copy becomes active without asking, like a new program does.
- **The web page shows programs, but copying happens in the app**, because programs live in the phone's database.
- Duplicating your own program uses the same code. Telling the owner about copies is on the later list: it needs more server work.

## 2026-12-22 · Programs for followers, sets, iPhone fixes (RJ)
- **Sharing programs is for Followers or Anyone**, the owner's choice; RJ expected a friend to be able to copy. Still off until switched on. New sharers start
  at Followers; whoever already shared stays at Anyone.
- **Any set can be removed during a workout**, not only added ones. It changes today, never the program.
- **In browsers, sheets drag only by their top bar.** A gesture around scrolling content is a risk on Safari that can't be tested here.

## 2027-01-01 · Discard, Train card, machines, warm-ups (grilling session)
- **The ✕ in a workout asks** Keep it for later / Finish now / Discard workout (two taps), on every page. RJ couldn't discard before the last page.
- **Train card:** › on every day, a filled ✓ circle + date on done days (dimmed), accent border + Start pill on the next one. RJ found the days didn't
  look tappable and the ✓ was hard to see.
- **Machines inside an exercise**, not separate exercises: the program slot stays the same, the user adds machines, and progress is per machine.
  Default is the machine used last time for the slot. Each machine has its own lasting note and plate setup. Progress groups machines under the exercise,
  each its own line; posts and friends see "Exercise · Machine". Any exercise can have machines (a barbell at two gyms). Not copied with a program:
  they're the owner's gym. Needs a new synced table and a server migration.
- **Warm-up rows: % of the top set or a typed weight, per row**, guidance only as now. RJ wants it to match how @glub set his up and will send a
  screenshot (glub's programs aren't shared, and the old web app only had %), so this waits.
- "Date doesn't update after finishing a program": the day-done-twice bug found by the E2E test (`programProgress` had no ORDER BY), fixed and published
  the same day. RJ to check.
- RJ sent @glub's screen: top set + 85% backdown, warm-ups 50% × 8 and 80% × 2–4 worked out from the top set, i.e. today's calculated warm-ups.
  So "like glub" = keep the % rows as they are; typed-weight rows are the addition. Warm-ups no longer wait.

## 2027-01-01 · Units per kind (RJ)
- RJ wants body weight in kg and lifts in lb. **Two settings (body weight, lifting) plus a per-exercise / per-machine override.**
- **Switching only changes the view** (RJ: "live conversions"): each set and weigh-in stores the unit it was typed in, and screens convert.
  Today a switch only relabels the numbers. Old rows get the user's current single unit when the phone updates. Needs synced columns (server migration,
  can share `0012` with machines). An older APK would show a converted row's raw number with its own unit: the update card should get people off 0.5.0.
- Friends see everything in the viewer's units. Excel uses the current settings, unit in each header.

## 2027-01-01 · Send to a friend, saved workouts, own reminders (grilling session; not built, RJ: "save it for later")
- **Your own reminders** (title, note, time, weekdays) in a **Reminders card on Home** that also holds the workout-day and weigh-in ones. Phone only,
  like reminders now. iPhones see the card with "Reminders need the Android app for now" (the web app can't schedule notifications), so the two don't drift.
- **Saved workouts on Train**: presets of one day each, started any time. A copied or sent single day lands there, and each can be added to a program as a new day.
  A started one is its own workout with no program (named after it, prefills from its last run), so it never muddles which program day is next.
- **Copy a day** on profiles, beside Copy program.
- **Send** a program, a day or a saved workout to **friends only** (mutual follows), with an optional note. The friend gets a **snapshot as it was when sent**.
- **Told through the bell + Feed dot and a "Sent to you" card on Home.** RJ wanted push too, then chose to put it off: it ends live testing in
  Expo Go. Push goes on the later list, to be designed for everything at once.
- Build notes, for whoever picks this up:
  - Saved workouts can be `program_days` under a fixed `program_id = 'saved'` with no `programs` row (neither side has a foreign key). Builder, sync,
    copy and schemes then work as they are, and older APKs never list them (they read days through their program). Needs `program_days.source`
    ("From @x"): phone database step after the other agents' v9 (machines) and v10 (units), server migration after `0012`/`0013`.
    A session from one: `program_id` NULL (older apps see a quick workout), `day_id` = the saved day, `program_exercise_id` = its slot.
  - Sends: a server table (sender, recipient, kind program/day, snapshot jsonb, note, created, dismissed). The **server builds the snapshot** from the
    sender's synced rows with `program_doc` (plus a one-day version), so the app syncs before sending and nothing a phone sends is trusted as a program.
    Functions: send (checks mutual follow and blocks, caps recipients), inbox, dismiss. The copy reuses `copyProgram` and `cleanScheme`.
  - **Don't add sends to `activity_rows`:** `ActivitySheet` in 0.5.0 and older shows an unknown kind as "@rj undefined". Use a separate `sends()` call
    and let the new app merge it into the list and the dot count.

## 2027-01-01 · RJ's 0.7.0 list (grilling session)
- **Versions:** x.Y.0 major features, x.y.Z small fixes (CLAUDE.md). This whole list ships together as **0.7.0** (RJ picked one release over 0.6.1 + 0.7.0).
- **Presets = saved workouts** as designed earlier, without Send or Copy a day (still parked), plus making one from scratch.
- **Cardio:** an exercise kind with segments (rows like sets), default fields per exercise with toggles, plus user-named fields with their own unit (RJ:
  "fully custom fields but there's default toggles at the start"). Optional targets in programs and presets. Posts show totals; Progress charts a chosen field.
  Needs a synced column for segment data and a server migration; older APKs must not break on cardio rows (they may show them as empty sets).
- **In-workout warm-ups:** add in the workout, then ask today only or keep in the program.
- **Active program:** accent hero card (RJ picked it from three mock-ups).
- **Themes:** 6 dark + 6 separate light presets, the most popular (GitHub's theme is the most installed on the VS Code Marketplace, then One Dark Pro,
  Dracula, Tokyo Night, Catppuccin; popular light ones: GitHub Light, Atom One Light, Catppuccin Latte, Solarized Light). Ice stays as the app's default.
  Custom themes: accent, background shade, up/down, live preview, contrast guard.
- **Font:** Saira Semi Condensed for headings, labels and numbers (RJ: no common AI fonts; this one reads like a sports-watch display and suits cardio numbers).
- **Fixes:** lb/kg flicker on an exercise's unit button in a workout; sideways scrolling on PC (workout pages, chip rows); chart units easier to tell apart.

## 2027-01-01 · Saved workouts, as built (0.7.0)
- Data as the earlier build notes said: `program_days` under `program_id = 'saved'` with no programs row, plus `program_days.source` (v11, `0014`).
  Server functions needed no change: sync reads the table's columns, and profiles, copying and `program_doc` only read days through a program.
- Train: a card per saved workout (first exercises, count, last done) with **Start** (Resume when it's the one in progress); tapping the card opens
  its editor (`saved/[id]`), which has Add to a program and Delete. Start stays on Train, where the "a workout is in progress" question lives.
- Program days get **Save as a workout** (opens the copy, so it can be renamed). Copies keep sets, cues and swap lists; a weekday stays with its program.
- A started one is like a quick workout (exercises can be added) but its slots keep their swap lists; "permanent" swaps change the saved workout.
  Last time (and the weights it fills in) comes from that saved workout first, then the exercise anywhere.
- v11 pulls from the start once, like v9, so a phone that was on 0.6.0 gets `source` on rows it fetched before.

## 2027-01-01 · Cardio build (Claude, inside RJ's 0.7.0 decisions)
- **Kind = muscle 'cardio'**, not a new column: every version and the server already carry `muscle`, so a cardio exercise stays a readable
  exercise on 0.6.0 (shown as "cardio · machine") and in backups. Built-in cardio exercises start with the library's default fields.
- **Segments are `session_sets` rows with `data`** (JSON `{du, v}`), weight and reps NULL, same fixed id. Everything lifting (volume, e1RM,
  PRs, movers, plates, friends' lifts) already needs `reps > 0`, so older apps and servers count nothing; new queries also skip rows with `data`.
  `unit` on a segment is lb for mi and kg for km, only to satisfy the column (0013 allows lb/kg).
- **Fields on `exercises.cardio`** (JSON: fields on, own fields with name/unit/adds up or averages, own distance unit). Switching a field off
  keeps numbers already logged. Distance follows the lifting unit (lb → mi) unless switched on the exercise's page; speed, pace and elevation follow it.
- **Time as minutes + seconds boxes** (number pad on every phone, no colon needed). Pace and split too.
- **Totals on the phone, not the server**: the feed sends each cardio exercise's raw segments (max 50) and fields; `lib/cardio.ts` checks every
  number (key shapes, 0..max per field, 40 fields, 4000 chars) and totals in the viewer's unit. One implementation for posts, history, Progress, Excel.
  Sums for time/distance/calories…, time-weighted averages for the rest, speed and pace from time ÷ distance when not typed.
- **Targets** ride on the slot's scheme: `{type: 'straight', sets: segments, repsLo: 1, repsHi: 1, cardio: {target, du}}`; older apps show "1 × 1".
- **Progress**: a Cardio tab beside Lifts; one chart per exercise (machines together), chips to pick the number; pace/split "Fastest" = lowest.
- **Excel**: a Cardio tab, a row per segment, a column per field used (own fields by name), a total row; times in minutes, pace as 8:05.
- Not done: a friend's cardio charts on their profile; copying a program doesn't bring the owner's own cardio fields (defaults are used).

## 2027-01-01 · Font back to the phone's own (0.7.3)
- RJ didn't like Saira Semi Condensed across the app: removed (package, loading, `useDisplay`); sizes and weights back to 0.6.0's.
  Chart labels keep the system font set in 0.7.2 for browsers (RJ: the axes are fine). Make your own and the light-theme fixes stay.
