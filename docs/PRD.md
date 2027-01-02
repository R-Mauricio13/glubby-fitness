# Glubby Fitness — product spec v1

As of 2026-12-10 · RJ · Source of truth for the product. Mirrors the Claude Doc
"Glubby Fitness — product spec v1" (https://claude.ai/artifact/LcH9kwcgw2HWH2BfdF4MoW); edit here from now on.

## Summary

Glubby Fitness turns the RJ Program tracker into a public, offline-first Android app: every user gets an account,
builds or starts programs, logs workouts and weigh-ins, and follows friends whose workouts appear in a Strava-style feed.

- **Offline-first.** Everything works and saves on the phone with no signal; data syncs to the server when a connection returns.
- **Android first, iOS later.** One codebase covers both; the first release is an APK. Until there's an App Store app, iPhones use the same app in Safari (the web app, `docs/WEB-APP.md`).
- **Built from the current app.** Plate calculator, warm-ups, themes and Excel export carry over, and the existing
  RJ program and its full history are imported into the founder's account.

## Architecture

The phone is the source of truth: every action writes to an on-device database first, and a sync queue pushes
changes to Supabase whenever there is a connection.

| Layer | Choice | Why |
| --- | --- | --- |
| App | React Native with Expo | One codebase for Android now and iOS later; native feel |
| On-device data | SQLite | Works fully offline; fast charts and history |
| Server | Supabase: login, Postgres, photo storage, row-level privacy rules | Free to start, open source, no lock-in |
| Sync rule | Latest edit wins, per item (set, weigh-in, note) | Simple and predictable; logs rarely conflict |
| Watch | Native Kotlin Wear OS app talking to the phone app | Expo cannot build watch apps |
| Distribution | APK on GitHub Releases; Google Play later | Free; Play Store costs $25 one-time |

**Cost note:** the Supabase Free plan pauses a project after a week of low activity and caps the database at 500 MB;
the Pro plan is $25 a month and never pauses ([Supabase pricing](https://supabase.com/pricing),
[free-tier pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)).

## Accounts and social

Accounts are public by default with a private option, finished workouts post to the feed automatically, and body
weight stays private unless the user chooses to share it.

| Area | Decision |
| --- | --- |
| Sign-in | Optional: the app works fully without an account. Email and password, plus Google (a browser page for now, native one-tap later); stays signed in offline after the first login |
| Email check | None during the beta; turn on confirmation (and a proper email service) before a public launch |
| First sign-in | An empty account gets the phone's data. If both already have data, the app asks: use the account's, or combine both |
| Your data | Change or reset the password; erase all training data but keep the account; delete the account |
| Signing out | Uploads what's left, then removes the workouts from the phone; warns first if something can't upload. They come back on the next sign-in |
| What syncs | Programs, workouts, weigh-ins, exercises (custom ones, notes, cues, plates), units, theme and Home cards. Not reminders, rest sound or a running rest: those belong to the phone |
| Profile privacy | Public by default; a private account approves each new follower |
| Usernames | Unique @handle chosen at signup |
| Posting | Finished workouts post automatically; the finish screen has a Share to feed switch (on) and an optional caption |
| Post content | Exercises with top sets; total volume, set count, program name, block and week; optional caption and photo. No duration. Each exercise shows its change since the last time: more weight, or the same weight for more reps, in green; anything else in grey. Tapping a post opens it as a page with every set, kudos and comments; tapping an exercise there opens that lift's chart |
| Photo on a post | One, any shape (very tall ones limited to 4:5), from the camera or the library. Added on the review page, or later from the post's Edit, where it can also be replaced or removed. Only people who can see the post can load it. With no signal the workout posts as usual and the photo follows when there is a connection |
| What gets posted | Workouts finished after joining, with Share to feed on. Imported and earlier workouts never post. A post can be taken off the feed; the workout stays in the history |
| Profile page | Photo, username, follower and following counts, optional bio (up to 160 characters), then Workouts (their posts), Lifts (the same charts as Progress) and Body weight if they share it. Photo and bio are visible to anyone signed in, also on private accounts |
| Who can see | Only signed-in people. Private accounts: approved followers only. Blocking hides both from each other |
| Not in posts | PR badges are not shown on posts in v1 |
| Reactions | Kudos and comments. Anyone who can see a post can comment (up to 500 characters). The writer and the post's owner can delete a comment; the owner can turn comments off per post, which also hides earlier ones |
| Activity | A bell on the feed with a list: comments and kudos on your posts, comments after yours on someone else's, new followers and requests. A dot on the Feed tab when something is new. **Decided 2027-01-01, not built:** programs and workouts sent to you show there too, and in a **Sent to you** card on Home until copied or dismissed. Phone notifications later |
| Lifts on a profile | Seen by whoever can see their posts. From all finished workouts, old and imported ones too, except those with Share to feed off |
| Finding people | Friends' photos in a row on top of the feed, one tap from their profile; username search; profile link |
| Profile link | `https://r-mauricio13.github.io/glubby-fitness/?u=<username>`, shared from your own Profile or a friend's page through the share sheet. It opens in any browser or app, on any device: a small web page (GitHub Pages) with the public overview, then on Android "Open in the app" (`glubby://u/<username>`), "Get the Android app" (latest release) and "Use it in the browser"; elsewhere (iPhones) "Open Glubby Fitness", the web app at `app/u/<username>`, with a line on adding it to the Home Screen. In the app, signed in: the person's profile; signed out: the public overview, then Sign in and on to their profile |
| Public overview | Username, photo and bio always; then only what the person switches on in Profile → Public profile (all off by default, private accounts too): **Highlights** (a headline up to 80 characters and up to 3 pinned lifts with best set, est. 1RM and change since the first time), **Body weight** (the full weigh-in chart), **Program** (the active program's days with exercises and sets × reps, no weights). Shown to anyone with the link, no account needed, and at the top of the in-app profile. The headline can be reported like a bio |
| Weigh-ins | Switch under Find people. Private by default; the user can opt in to share full details (numbers and chart) with followers |
| Safety | Block; report a comment, a post, or someone's photo and bio (pick a reason). It disappears for whoever reported it at once, and for everyone when the admin removes it. The admin (RJ) sees "reports to review" on Profile and removes or keeps each one |

## Home screen and navigation

Home is a stack of cards the user turns on, off and reorders; the weigh-in trend card is on by default and Home sits
in the center of the bottom bar.

**Navigation:** Feed · Train · **Home** · Progress · Profile. Train opens programs and Quick workout; weigh-ins live
on Home and in Progress.

**Customizing:** an Edit home screen lists every card with an on/off switch and a drag handle.

| Card | Shows | Default |
| --- | --- | --- |
| Weigh-in trend | Chart with 7-day average, latest weight, week and month change | On |
| Quick weigh-in | Log your weight now, or for any past day and time (day, time and weight can be corrected later in Progress) | On |
| Next session / resume | Up next in the active program, or resume an unfinished workout | On |
| Consistency | Calendar of the last 5 weeks (one row per week) with training days filled in, workouts this week, weeks in a row | On |
| Strength movers | Exercises with the biggest estimated 1RM gain this month, with mini charts | Off |
| Friends' activity | Latest 3 posts from people you follow, linking to the feed | Off |

## Programs and workouts

Users either follow a program they built or start a spontaneous Quick workout; both log the same way and both post
to the feed.

| Area | Decision |
| --- | --- |
| Program shape | Days, each a fixed list of exercises. Each exercise in a day can carry a hand-picked swap list (its variations, as in the RJ Program web app), edited in the program builder |
| Set schemes | Sets × reps (default for new exercises: 3 × 10, optional rep range), top set + backdown %, or custom: the user defines each set's reps. In a workout, "+ Add a set" adds extra sets for that day only |
| What's next | User picks: rotation (next unfinished day, then the next week) or fixed weekdays with reminders |
| Exercise library | About 200 built-in exercises tagged by muscle and equipment, searchable, plus the user's own custom exercises |
| Equipment tag | Barbell, Smith and plate-loaded equipment turns the Plates switch on automatically |
| Swaps mid-workout | Swap shows the slot's hand-picked list first, each with the last weight × reps, and "Browse all exercises" for the full library. Logged as that exercise today; option to make it permanent in the program. Something picked from the full library can join the list (a switch, on by default). Quick workouts go straight to the library |
| Note for today | Each exercise in a workout has its own note ("last rep to failure"), separate from the lasting machine note. Typed at the end of the exercise page; shown on the review page, next time under the same exercise ("Last time: …"), in Progress under that workout's set, and in the Excel export. Private: never on posts |
| Quick workout | "Start new workout" on Train (a small button when there's a program): add exercises from the library or custom list as you go, then finish and post |
| One at a time | Starting another workout while one is in progress asks first: resume it, finish it (saved, not posted) or discard it |
| Programs are personal | A copy belongs to whoever made it: they edit it freely, and later changes by the owner don't reach it |
| Copy a program | **Copy program** on every program shown on a profile, for anyone who can see it, signed in or not. Copies days, exercises, set schemes, schedule and weeks, swap lists and cues; never weights, machine notes or program notes. A custom exercise reuses the copier's exercise of the same name, otherwise it joins their library. Then the copy opens and asks whether to make it current. It says "From @username", only to the copier |
| Sharing programs | Profile → Public profile: under the Programs switch, a checklist of which programs show. The owner picks who sees and copies them: **Followers** (the start) or **Anyone** with the link. Only ticked ones show: making another program current shows nothing by itself. On a profile the current program is open and the others are folded to name and day count. The web page shows the same, and its Copy button opens the app (Android app, web app elsewhere). Each program has its own Report program, for people with an account; removing hides that program from the profile, not from the owner's phone |
| Sets in a workout | Add a set, or remove any set (×), for today only; one already logged asks first. Top + backdown keeps its two sets |
| Duplicate | "Duplicate" in the program builder copies one of your own programs |
| Leaving a workout | The ✕ on any workout page asks: **Keep it for later** (as before: saved, resume from Train), **Finish now** (the review page) or **Discard workout** (two taps) |
| Train card | Each program day is a button: a › at the end. Done this week: a filled accent circle with ✓, the date of the latest time, the row dimmed. Next: an accent border and a Start pill. Any day can be started again, also after the block is done, and its date updates |
| Machines | Any exercise can have a list of machines the user adds ("Leg press" → "Cybex", "Hammer Strength"). In a workout the exercise page picks one (the one used last time for that slot; one tap to switch; none until some are added). Last time, progress, bests and PRs are per machine; Progress groups them under the exercise, each machine its own line; posts and friends see "Leg press · Cybex". Each machine keeps its own lasting note and plate setup (rest time stays per exercise). Workouts from before machines stay under the exercise with no machine. Copying a program never brings machines |
| Saved workouts | **Decided 2027-01-01, building for 0.7.0 (without Send, which stays parked).** A list on Train below the programs: single workouts (one day's exercises and sets) to start any time, like presets. Each one: Start, Edit, Add to a program (pick which; added as a new day at the end), Send, Delete. Also made from scratch on Train. Made by copying a day (from a profile or a send), or by saving one of your own days. "From @username" on copies, only to the copier. Synced like programs. Starting one logs its own workout under its name, with no program: it prefills from the last time you did that saved workout, else your last sets of each exercise; it never moves a program's next day; Excel puts it with quick workouts |
| Copy a day | **Decided 2027-01-01, not built.** On a program shown on a profile, each day can be copied by itself ("Save workout") as well as the whole program. A copied day becomes a saved workout. Same rules as copying a program (no weights, machines or notes; custom exercises matched by name) |
| Active program | **0.7.0.** On Train the active program is a hero card: accent-tinted background and accent border, an "Active" pill, block and week, a progress bar of this week's days, the day list, and the next day's Start. Other programs stay plain below |
| Warm-ups in a workout | **0.7.0.** "+ Add a warm-up" on each exercise's page in a workout: % of the top set or a typed weight, plus reps. Then it asks **Today only** or **Keep it in the program** (also changes the program slot's scheme). Quick workouts: today only |
| Cardio | **0.7.0.** Cardio exercises (Treadmill, Outdoor run, Walk, Stationary bike, Outdoor ride, Rower, Stairmaster, Elliptical, Jump rope, Swim, Ski erg, Air bike, Hike; custom ones too) sit in workouts, program days and saved workouts like any exercise. Their page logs **segments** instead of sets: each row has its own time, speed, incline, distance, heart rate, etc.; one row for a steady run, several for intervals; totals below. **Fields:** each cardio exercise starts with default fields switched on (treadmill: time, speed, incline, distance, heart rate; bike: time, resistance, distance, cadence, heart rate; …); any field can be switched on or off per exercise, from a list (calories, pace, steps, level, floors, watts, …) plus fields the user names with their own unit. **Target** (optional, in the builder): e.g. "20 min" or "2 mi at 12%", shown with last time. **Distance** in mi or km, following the lifting unit (lb → mi), switchable per exercise. Posts and history show totals (Treadmill · 30:00 · 1.8 mi · avg HR 148). **Progress:** each cardio exercise has a chart with a picker for the number to follow (time, distance, pace, incline, …). Not in lifting volume; rest timer works as usual; Excel gets a cardio layout (a column per field) |
| Send to a friend | **Decided 2027-01-01, not built.** Send on a program (in the builder), on each of its days and on each saved workout. Opens your friends (people you follow who follow you back; pick one or more) and an optional short note. The friend gets it as it was when sent, even if you edit or delete yours later. They see "@rj sent you Upper 1" with the note and **Copy** / **Not now**: a program is copied like one from a profile, a day becomes a saved workout. Blocking stops sends both ways |

**Units:** each user picks lb or kg at signup (defaulting from the phone's region) and can change it in settings;
plate sets follow the unit (lb: 45, 35, 25, 10, 5, 2.5; kg: 25, 20, 15, 10, 5, 2.5, 1.25).
**Decided 2027-01-01, not built:** two settings in Profile, **body weight** and **lifting** (lb or kg each), and any exercise (or machine) can
override the lifting unit. Every set and weigh-in remembers the unit it was typed in; screens convert live to the unit being viewed (lifts
rounded to 0.5 kg / 1 lb, body weight to 0.1), so switching changes only the view and switching back shows the original numbers. Rows from
before count as typed in the single unit the user had then. Plates, steps and "Use as top set" follow the exercise's unit. Friends' posts and
profiles show in the viewer's units. Excel: lifts in the lifting unit, weigh-ins in the body-weight unit, unit in each header.

## Features in v1

Five features carry over from the RJ Program web app, two are new, and the founder's existing data is imported once.

| Feature | Status | Notes |
| --- | --- | --- |
| Plate calculator and plate visuals | Carried over | Same layout as the RJ Program app: a bar with tappable plates, round plate buttons, Undo / Clear, both or one side, bar / sled weight, "Use … as top set". A Plates button on every set (when the exercise's Plates switch is on), plus "Use for all sets", which skips sets already logged; per-set plate drawings, per-exercise Plates switch, plates pop-ups in Progress and History |
| Warm-up calculator | Carried over, now per exercise | Set in the program builder for any scheme: each warm-up is a % of the first working set × reps, with plates. Off for new exercises; one tap fills in 50% × 8, 80% × 2–4. Exercises saved before this change keep 50/80 on top + backdown. **Decided 2027-01-01, not built:** each warm-up row picks its own kind, % of the top set or a typed weight, plus reps, mixed freely; still guidance only in the workout (not logged, not in volume). @glub's setup (RJ's screenshot): top set + 85% backdown, W1 50% × 8 and W2 80% × 2–4 from the top set; the % kind keeps exactly that |
| Color themes | Carried over, reworked for 0.7.0 | 6 dark and 6 separate light presets from the most popular editor themes (one list, each picked on its own): dark GitHub Dark, One Dark, Dracula, Tokyo Night, Catppuccin Mocha, plus Ice (the app's own, still the default); light GitHub Light, One Light, Catppuccin Latte, Solarized Light, Tokyo Night Day, Rosé Pine Dawn. Removed themes move to the closest kept one. **Make your own:** start from any preset, pick the accent (swatches or hex), the background shade (a slider, within limits) and the up/down colors; a live mini preview of the app shows each change before saving. Text on the accent is chosen for contrast automatically, and colors too close to the background are refused. Syncs with the account like the theme. **Font (0.7.0):** headings, labels and big numbers in Saira Semi Condensed; body text stays the phone's font. **Charts:** the unit is in the chart title and on every value ("225 lb"), not only a small label |
| Excel export | Carried over, generalized | One consistent template built from each user's own program: a tab per day, a block per week, set columns in order. Weight and reps in separate columns ("Top set" / "Backdown" when the whole day uses them). One training block per file, chosen in Profile. Weeks not trained yet are shown blank, to print. Extra tabs: quick workouts and weigh-ins |
| Rest timer | New | Started by hand from a bar above Back / Next, always there on exercise pages: rest length, −15 / +15 s, Start (Skip while running). Tap the time to type an exact length. Each exercise remembers its last length (2:00 until first changed). At zero: vibration, optional sound (switch in Profile), a notification if the screen is off or another app is open; the bar then counts up until dismissed |
| Reminders | New | Off until switched on in Profile. Workout days: one time of day, on the program's weekdays, or on days the user picks for rotation programs (names the workout up next); skipped if already trained that day. Weigh-in: daily at a set time; skipped if already logged. **Decided 2027-01-01, not built:** your own reminders too (title, optional note, time, weekdays; all seven = daily), each switchable and deletable. All reminders, the two above included, live in a **Reminders** card on Home (on by default, can be turned off in Edit home; Profile links to it). Reminders stay on the phone that set them. On iPhones (web app) the card shows with "Reminders need the Android app for now" |
| Exercise notes and cues | Carried over | Per-exercise note for machine and settings; cue under the name |
| RJ program import | One-time | Backup from the RJ Program web app imports program, sessions, weigh-ins, notes, plate setups and each slot's swap list |

## Watch app

A Wear OS companion app ships right after v1 (as v1.1); it mirrors the workout running on the phone so the phone can
stay in a bag.

- **Devices:** Wear OS watches (Pixel Watch, Galaxy Watch 4 and newer). Apple Watch comes with the iOS app.
- **On the watch:** current exercise, warm-ups and target, weight and reps steppers, Submit to log the set and move to the next, and the rest timer.
- **How it connects:** the workout starts on the phone; the watch talks to the phone app, which saves and syncs.
- **Build note:** Expo cannot build watch apps, so this is a separate small native Kotlin (Compose for Wear OS) app paired with the phone app.

## Rollout

Glubby Fitness ships in four phases; the core app goes to a friends beta before any social features are built.

| Phase | Scope | Gate |
| --- | --- | --- |
| 1 · Core app | Accounts and sign-in, programs and logging, Home cards and weigh-ins, offline sync, plates and warm-ups, themes and Excel export, rest timer and reminders, RJ data import | Friends beta: APK on GitHub Releases |
| 2 · Social | Follows and privacy, workout feed, kudos and comments, username search, block/report/review, weigh-in sharing | |
| 3 · Watch app (v1.1) | Wear OS companion: current exercise, weight/reps/submit, rest timer on the wrist | |
| 4 · Play Store + iOS | Google Play listing, iOS app from Expo, Apple Watch | |

**Later list** (not scheduled): push notifications for sends, kudos, comments and follows (need a dev build instead of Expo Go, a push service, and web push for iPhones; design them together), telling someone their program was copied, Health Connect sync (smart-scale weight in, workouts out),
PR badges on posts, body measurements and progress photos, weekly volume by muscle, muscle heatmap.

## Open questions

- [ ] Custom set scheme: can a custom set be a % of another set, or only fixed reps and weight?
- [x] Comments: a private account's followers can comment, and comments can be turned off per post
- [ ] Supabase free tier pauses after a week with no activity: accept for the friends beta, or plan the $25/month Pro tier before public launch?
- [ ] Account deletion and data export: needed for the Play Store; confirm the flow before phase 4.
