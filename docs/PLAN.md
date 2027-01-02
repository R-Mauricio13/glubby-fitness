# Glubby Fitness — build plan

Phases follow `docs/PRD.md` → Rollout. Tick items as they land; add new ones where they belong.
Each item should be shippable on its own (an APK RJ can install and try).

## Phase 1a · Offline core app — v0.1.0 (released 2026-12-10)
- [x] Expo Router tabs: Feed · Train · Home (center, opens first) · Progress · Profile
- [x] SQLite schema, sync-ready (UUID ids, `updated_at`, soft deletes), migrations via `user_version`
- [x] Home cards: weigh-in trend, quick weigh-in, next session/resume, streak (on); strength movers, friends (off)
- [x] Edit home: on/off + reorder (now with drag handles)
- [x] Programs: days with fixed exercises; schemes top+backdown %, straight, custom; rotation or weekdays; N-week blocks
- [x] Workout logger: swipe pages, last-time prefill, auto backdown, warm-ups, plate drawings, Plates switch,
      notes, swap today/permanent, quick workout, review with caption + Share to feed switch, discard
- [x] Weigh-ins for any past day and time, and editing them (`WeighSheet.tsx`)
- [x] Progress: best-set and est. 1RM chart per exercise, plates per past set; weigh-in history with deletes
- [x] 12 themes, lb/kg
- [x] RJ Program backup import; JSON backup export/restore
- [x] GitHub Actions: signed release APK on every push to main; APK attached to published releases
- [x] Session handoff kit: CLAUDE.md, docs/, grill-me and handoff skills

## Phase 1a · still to do (before friends beta)
- [ ] **RJ to test v0.1.0 on a real phone** and report bugs (first real-device run; nothing verified on Android yet)
- [ ] Rest timer (design: PRD + DECISIONS 2026-12-10)
  - [x] Schema v2: `exercises.rest_seconds`, remembered rest length (backups copy all columns, so it's covered)
  - [x] Bar above Back / Next: length, −15 / +15, Start / Skip, count-up at zero; survives swiping and leaving the workout
  - [x] Tap the time to type an exact length
  - [x] Vibration, sound switch in Profile, local notification (`expo-notifications`), exact-alarm prompt on first timer
  - [ ] RJ: check screen-off timing on his phone, in Expo Go and in an APK
- [x] Reminders: workout-day and weigh-in notifications (Profile; `src/lib/reminders.ts`, rules in `reminderPlan.ts`)
  - [ ] RJ: check one of each arrives on his phone
- [x] Excel export: one tab per program day, a block per week, set columns in order, plus quick workouts and weigh-ins
  - [ ] RJ: export once from his phone and open the file
- [x] Plate calculator sheet (tap plates, both sides / one side, bar/sled weight, "Use as top set"), saved per exercise
- [x] Edit home: drag handles instead of arrows
- [x] Exercise library to ~200 entries (224), with search by equipment, muscle and other names
- [x] Show program-level cues (`program_exercises.cue`) on the logger; the exercise's own cue wins when both exist
- [x] Total volume and set count on the review page (duration removed at RJ's request) (`sessionTotals`, reuse for posts)
- [x] Set `expo.version` to match the release (0.1.0)
- [x] Live testing with Expo Go + `scripts/live.mjs` auto-pull from the `live` branch (`docs/LIVE-TESTING.md`)
- [x] RJ: first live-testing run on his phone
- [x] Tab bar and screen bottoms clear of Android's navigation bar (safe-area insets)
- [x] Speed: data version out of the app context (no app-wide re-render per write), hidden screens refetch only when
      shown, no reload on workout swipes, React Compiler on
- [x] Warm-ups per exercise (any scheme, off by default, 50/80 preset); sets × reps default 3 × 10; "+ Add a set" in workouts
- [x] Swap lists per slot and notes for today (design: PRD + DECISIONS 2026-12-14)
  - [x] Phone database v6: `program_exercises.swaps`, `session_exercises.note`; RJ Program lists filled in
  - [x] RJ ran `0007_swaps_and_session_notes.sql` (really on 2026-12-21; the earlier "confirmed" was wrong)
  - [ ] RJ: try swapping and a note on his phone
- [x] RJ's list 2027-01-01 (design: PRD + DECISIONS 2027-01-01), in APK 0.6.0; RJ ran `0012` and `0013`
  - [x] ✕ in a workout asks: Keep it for later / Finish now / Discard workout; Train's In progress card has Discard too
  - [x] Train card: › on days, filled ✓ + date, next day highlighted with Start
  - [x] Machines per exercise: new synced table + server `0012`, machine on each workout exercise, per-machine last time / Progress / note / plates,
        "Exercise · Machine" on posts; not copied with programs
  - [x] Warm-up rows: % of top set or typed weight, mixed per row (the % kind stays as @glub uses it)
  - [x] Units: body-weight and lifting settings, per-exercise/machine override; unit stored per set and weigh-in, live conversion everywhere
        (Home, Progress, workout, posts, friends, web page, Excel); plates and steps follow the exercise's unit
  - [ ] Per-machine unit: `machines.unit` exists and `exerciseUnit` reads it, but nothing sets it yet
  - [ ] Public-profile pins per machine? (now every machine of an exercise together) — ask RJ
  - [ ] RJ: try machines and units on his phone (only tested in Edge)
  - [ ] RJ: check the day date updates after doing a day again (fixed in `programProgress`, published 2027-01-01)
- [ ] Speed, round 2: RJ says faster but "still a bit clunky" (2026-12-10). Find out which screens, and compare with `--no-dev --minify`

## Phase 1b · Accounts and sync
- [x] Supabase project created and connected (`docs/SUPABASE.md`, steps 1–3; values in `.env`)
- [ ] **RJ: Google sign-in** (`docs/SUPABASE.md`, step 4)
- [x] Sign-in: email/password, password reset by emailed link, change password, Google through a browser page; @handle and units at signup
  - [x] Email sign-in on RJ's phone
  - [ ] Google on RJ's phone (after step 4)
  - [ ] Google native one-tap (needs a dev build)
  - [ ] Email service (SMTP): needed for password resets for anyone but RJ, and for email confirmation before a public launch
  - [ ] RJ: try a password reset on his phone (the real email and its link are untested)
- [x] Postgres schema mirroring the SQLite tables, row-level security per user (`supabase/migrations/0001…`)
- [x] Sync queue: push local changes, pull remote, latest `updated_at` wins per row; first sign-in uploads local data (`src/lib/sync.ts`)
- [x] Profile: account, sign out, delete account, erase all data (account and settings stay)
- [x] Import: shows what's in the file first; RJ Program imports can be repeated without doubling anything
- [x] Registering with data already on the phone: the app says it comes along, confirms what was backed up; "Keep both" first when both have data (2026-12-15)
  - [ ] RJ: try it on his phone

## Phase 2 · Social
First version (RJ, 2026-12-10): follow, feed, kudos. Comments, reports, photos, QR and weigh-in sharing come after.
- [x] `0002_follows_feed_kudos.sql` run on the real project (2026-12-10)
- [ ] RJ: try the feed on his phone with a friend or a second account
- [x] Follows (public / private with approval), username search, profile page, block
- [x] Feed of followed users' finished workouts (exercises + top sets, sets and volume, caption); remove from feed
- [x] Kudos, and who gave them
- [x] Home "Friends' activity" card goes live
- [x] Profile photo, bio and follower / following counts (RJ asked)
  - [x] RJ ran `0003_profile_photo_and_bio.sql`; tested on the real project
  - [ ] RJ: add a photo on his phone (choosing and cropping is untested there)
- [x] Change since last time on posts, full workout on tap, friends' lifts and weigh-ins on their profile, friends row on the feed (RJ asked)
  - [x] RJ ran `0004_friends_lifts_and_weighins.sql`; tested on the real project
- [x] Spacing pass over every screen (RJ asked)
  - [ ] RJ: check on his phone
- [x] Comments, reports (also for photos and bios), admin review list, activity list
  - [x] RJ ran `0005_comments_reports_activity.sql`; tested on the real project
  - [ ] RJ: make himself admin (`docs/SUPABASE.md`) and decide on one report
- [x] 0.3.0 APK built (2026-12-11)
  - [x] RJ tried it: the keyboard covered the box you type in, on every screen
- [x] Keyboard: every screen and sheet keeps the focused box visible (`KeyboardScroll` and `Sheet` in `ui.tsx`)
  - [x] RJ: works on his phone
- [x] 0.4.0 APK built (2026-12-11; keyboard, photos, header bar)
  - [x] Published as `v0.4.0`
- [x] 0.5.0 APK built and published (tag `v.0.5.0`; swap lists, notes for today, profile link)
  - [ ] RJ: try it
- [ ] Before friends join: delete `@test_friend`
- [x] Photo on posts (design: PRD + DECISIONS 2026-12-11)
  - [x] Server: private photo storage that follows the post's own visibility, photo on `feed`, cleanup when a post or account goes
  - [x] Phone: pick or take a photo on the review page, upload queue that survives no signal, shown on posts
  - [x] Add, replace or remove it from the post's Edit; reporting a post covers its photo
  - [x] RJ ran `0006_post_photos.sql`; tested on the real project
  - [x] RJ: posted photos show on his phone (were grey; now loaded through signed links), and no gap above the back arrow
  - [ ] RJ: take a photo with the camera
- [ ] Profile link and public overview (design: PRD + DECISIONS 2026-12-14; the QR code was dropped 2026-12-11)
  - [x] Server `0008`: public switches, headline, pins on profiles; `public_profile(handle)` callable without an account; headline reportable
  - [x] Profile → Public profile: switches, headline, pin up to 3 lifts, Share profile link; Share on friends' pages
  - [x] Overview at the top of profiles in the app; `u/[handle]` route (signed out: overview, Sign in, then the profile)
  - [x] Web page in `site/` (`scripts/build-site.mjs --publish` puts it on the `gh-pages` branch)
  - [x] RJ: run `0008`, switch on GitHub Pages (checked live 2026-12-14)
  - [ ] RJ: see the Public profile card on his phone (Expo Go was on an old copy), save choices, open a link from WhatsApp and a desktop browser
- [x] Opt-in weigh-in sharing (part of `0004`)
- [ ] Notifications for follow requests, kudos and comments (needs push: not decided, not possible in Expo Go)

## Copy a program (design: PRD + DECISIONS 2026-12-21)
- [x] Phone: copy code in `repo.ts` (new ids, custom exercises matched by name, swap lists mapped) and Duplicate in the program builder
- [x] Server `0010`: which programs are shared, shared programs with schedule, weeks, swaps and cues in `public_profile`, reports and removal
- [x] Public profile card: checklist under the Programs switch, and a line saying cues and swap lists are included
- [x] Profiles: current program open, others folded, Copy program, then "Make it current?"; "From @username" on the copy
- [x] Web page: several programs, Copy opens the app
- [x] Review: reported program text, Remove hides the program
- [x] RJ: run `0010` (2026-12-21)
- [x] Followers or Anyone for shared programs (`0011`, 2026-12-22)
- [ ] RJ: run `0011`, share his program, have his friend copy it
- [ ] RJ: copy a program between two accounts on a phone
- [x] Publish the web app and profile page (`build-site.mjs --publish`), after `0010` and with RJ's yes (2026-12-21)

## 0.7.0 · RJ's list 2027-01-01 (design: PRD + DECISIONS 2027-01-01 "0.7.0 list")
- [ ] Fixes: lb/kg flicker (exercise unit button), PC sideways scroll (workout pages, chip rows), units on charts
- [ ] Active program hero card on Train
- [ ] Warm-ups added in a workout (today only / keep in the program)
- [x] Saved workouts (presets) on Train: phone v11 + server 0014 (list, + New workout, Start, edit screen `saved/[id]`, Add to a program, Delete, Save as a workout on program days)
- [x] Cardio: segments, fields, targets, totals on posts, Progress chart, Excel: phone v12 + server 0015 (branch `feat-cardio`)
- [ ] Themes: 6 dark + 6 light presets, Make your own with preview; Saira Semi Condensed font
- [ ] RJ runs 0014 + 0015, then web app + APK 0.7.0 from the same commit

## Send to a friend, saved workouts, own reminders (design: PRD + DECISIONS 2027-01-01; not started, RJ parked it)
- [ ] Saved workouts on Train: list, Start (own workout, no program), Edit, Add to a program, Delete; "Save as a workout" on your own days
- [ ] Copy a day from a profile (beside Copy program) → saved workout
- [ ] Server: sends table + send / inbox / dismiss (friends only, snapshot built on the server); needs RJ to run it
- [ ] Send button on programs, days and saved workouts: friend picker + note; bell, Feed dot and "Sent to you" card on Home with Copy / Not now
- [ ] Own reminders + Reminders card on Home (holds workout-day and weigh-in too); web app shows "Android app for now"
- [ ] Check every piece on the web build and Android; say which APK and web build handle the new server migration

## iPhones: the web app (RJ, 2026-12-15; `docs/WEB-APP.md`)
- [x] Runs in Safari: service worker for cross-origin isolation (COEP require-corp), offline cache, one tab at a time
- [x] Served from GitHub Pages at `app/`, built with the profile page (`scripts/build-site.mjs`)
- [x] Web fixes: backup import, exports through the share sheet, rest-timer beep, reminders hidden, email links with the base path,
      Add to Home Screen card, screens opened from links get a back arrow (also on Android)
- [x] Faster first start: built-in library inserted in one statement (also on Android)
- [x] Tested in Edge (real database) and WebKit (Safari's engine, with a stand-in for its missing file handles), incl. a throwaway account
- [x] Published to GitHub Pages (2026-12-20) and tested against the live site in Edge and WebKit
- [x] Wide screens (computer, iPad): the app is a 480-wide centred column
- [x] Search people without an account: profile page and the app signed out (`0009`, run 2026-12-20)
- [ ] Pull changes every minute or two while the app is open (offered to RJ, not decided)
- [ ] RJ: add the redirect URL in Supabase (`docs/WEB-APP.md` → Known limits)
- [x] Fixes from a friend's first try (2026-12-22): workout pages scroll, keyboard, sets, new exercise shown, swiping
- [x] Checked in WebKit; new exercise still lost after adding in Edge, fixed (2027-01-01)
- [x] RJ's list (2027-01-01): workout breakdown from history, delete workouts, put back on the feed; Snatch and Clean & Jerk
- [ ] Publish them (`build-site.mjs --publish`) with RJ's yes, then check on his friend's iPhone
- [ ] RJ: try it on an iPhone: Add to Home Screen, a workout with the rest timer, keyboard over boxes, notch spacing, export, sign in
- [ ] Password reset that works from the Home Screen app (`token_hash` link in the email template + `verifyOtp`)
- [ ] Rest alerts and reminders with the app closed: needs Web Push from a server (not decided)

## Phase 3 · Wear OS companion (v1.1)
- [ ] Kotlin / Compose for Wear OS app paired with the phone app
- [ ] Current exercise, warm-ups, target, weight/reps steppers, Submit → next, rest timer

## Phase 4 · Play Store + iOS
- [ ] Play Store listing ($25 one-time), privacy policy, account deletion flow
- [ ] iOS build (App Store, $99/year), Apple Watch later. Until then: the web app

## Later list
Tell someone their program was copied · Health Connect · PR badges on posts · body measurements and progress photos ·
weekly volume by muscle · muscle heatmap
