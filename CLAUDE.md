@AGENTS.md

# Glubby Fitness — context for Claude

Offline-first strength training app (Android APK first, iOS later) by RJ (GitHub `R-Mauricio13`).
It grew out of the RJ Program web tracker (repo `R-Mauricio13/gym_program`, live at
r-mauricio13.github.io/gym_program), which keeps running unchanged.

**Start every session by reading:** `docs/HANDOFF.md` (where we stopped) → `docs/PLAN.md` (what's next) →
`docs/PRD.md` (what we're building) → `docs/DECISIONS.md` (why). Update HANDOFF and PLAN before you finish.
Use the `grill-me` skill before building anything the PRD doesn't already decide.

## Stack
- Expo SDK 58 (React Native), Expo Router, TypeScript strict, `expo-sqlite` as the on-device source of truth.
- Supabase (auth, Postgres, row-level security) for accounts and sync, live; the project's public address and key are in the committed `.env` (`docs/SUPABASE.md`).
- Sync rule: latest edit wins per row. Every synced table has `id` (UUID), `updated_at` (ms), `deleted` (soft delete).

## Map
- `src/app/` routes: `(tabs)/` = feed · train · index (Home, centered) · progress · profile; `workout.tsx` (logger),
  `program/[id].tsx` (builder), `edit-home.tsx`, `people.tsx`, `person/[id].tsx`, `post/[id].tsx`, `review.tsx`.
- `src/db/schema.ts` migrations (bump `PRAGMA user_version`; never edit an old step), `src/db/repo.ts` all queries.
- `src/lib/store.tsx` app context: settings, theme, `useData(fn, deps)` + `bump()` to refresh screens after writes.
- `src/lib/reminders.ts` schedules workout/weigh-in reminders; `reminderPlan.ts` holds the rules (pure).
- `src/lib/restTimer.ts` rest timer state + alerts (outside React), `src/components/RestBar.tsx` its bar.
- `src/lib/units.ts` units per kind: each set and weigh-in keeps its unit, shown converted (`exerciseUnit`: machine → exercise → lifting setting).
  Machines: `machines` table, `MachinePicker.tsx`; a lift is exercise + machine (`liftKey` in `repo.ts`).
- `src/lib/training.ts` set schemes, warm-ups, plates. `src/lib/backup.ts` RJ Program import + JSON backup.
- `src/lib/sync.ts` sync engine (phone side), `supabase/migrations/` server side, `auth.ts` sign-in. A new synced column needs a step in
  `schema.ts` and a new server migration.
- `src/lib/social.ts` follows, feed, kudos (server functions in `supabase/migrations/0002…`, online only), `src/components/Post.tsx` post cards (`post/[id].tsx` shows one in full, with `Comments.tsx`); `activity.ts` the Feed dot; `review.tsx` reports, admin only. `src/lib/photos.ts` profile photos (Supabase Storage), `postPhotos.ts` + `components/PostPhoto.tsx` the photo on a post (upload queue, private bucket).
- Saved workouts: `program_days` under `program_id = SAVED` ('saved', no programs row) in `repo.ts`; `SavedWorkouts.tsx` on Train,
  `saved/[id].tsx` edits one with `DayEditor.tsx` (the builder's day card, shared). A started one is a session with no program and `day_id` = it.
- Copying programs: `copyProgram` / `duplicateProgram` in `repo.ts`, shown by `Overview.tsx`, chosen in `PublicProfileCard.tsx` (server `0010`). Run anything that comes from
  another person's phone through limits before saving it (`cleanScheme`).
- Browser differences: `src/lib/browserKeyboard.ts` (keyboard), no `onMomentumScrollEnd`, and pages of a `pagingEnabled` ScrollView need `flex: 1` or they can't scroll.
  Test scrolling with real touch events (CDP `Input.dispatchTouchEvent`): Playwright's own scrolling also works on pages a finger can't move.
- For on/off states use `aria-checked`, `aria-expanded` and so on: the web build ignores `accessibilityState`.
- Cardio: `src/lib/cardio.ts` (fields, segments, totals, pure), `CardioPage.tsx` (workout page), `CardioTarget.tsx` (program target),
  `CardioProgress.tsx`. An exercise is cardio when `muscle = 'cardio'`; a segment is a set row with `data` (weight and reps empty).
  Lifting numbers leave out rows with `data`.
- `src/components/Lifts.tsx` (lift chart and list) and `WeighTrend` in `HomeCards.tsx` serve both your own data and a friend's: reuse them.
- `src/lib/excel.ts` Excel export layout, `xlsx.ts` the file writer; `shareFile.ts` hands files to the share sheet.
- `src/components/TopBar.tsx` is the stack header on Android (back arrow + title); set titles through `options.title` as usual.
- `src/components/` UI kit (`ui.tsx`), charts, plates, exercise picker, scheme editor, Home cards.
- `src/data/exercises.ts` built-in library (239 with 13 cardio; new ones reach phones through `addMissingLibrary` in `schema.ts`), `src/data/rjProgram.ts` RJ Program for imports.
- `plugins/withReleaseSigning.js` config plugin; `.github/workflows/android.yml` APK build.
- Web app for iPhones (GitHub Pages, `app/`): `scripts/build-site.mjs`, `site/app/` (service worker, boot script), `app.config.js` (base path). Read `docs/WEB-APP.md` before touching it.

## Conventions
- **iPhone (web app) and Android must never drift apart** (RJ, 2027-01-01). They share one codebase: a fix for one is checked on the
  other too (web build for iPhones, Expo Go / APK for Android), and neither ships a feature or server change the other can't handle.
  When a server migration changes what an app sends or reads, say which APK and which web build handle it, and keep older APKs working.
- Never create or edit `android/` or `ios/` by hand (generated by `expo prebuild`). Native config = app.json + plugins.
- Writes go through `repo.ts`, then call `bump()`: only `useData` listens, and hidden screens refetch when shown.
  Inside the workout, prefer its local `reload()` over `bump()` so the rest of the app stays idle.
- React Compiler is on: follow the rules of React; an `eslint-disable` of a react-hooks rule makes it skip that
  component. Downloading `react-compiler-healthcheck` is blocked here; check compiled output in the web bundle
  (`expo export --no-minify`, look for `$[n]` cache checks).
- Sets use the fixed id `${sessionExerciseId}:${setIndex}` (upsert).
- Colours come from the theme (`useTheme()`); no hard-coded colours in screens. 12 themes (6 dark, 6 light) in `src/theme/themes.ts`, contrast
  and `#rrggbb` checks in `theme/color.ts`, Make your own in `ThemeSheet.tsx` (setting `theme_custom`). Headings, labels and numbers use
  Saira Semi Condensed (`theme/fonts.ts`, through `Txt`/`useDisplay` in `ui.tsx`); it has no tabular digits, so not for ticking numbers.
- Lists with lines: `Rows` in `ui.tsx`, each row with its own vertical padding (a border inside a `gap` container looks lopsided).
- Text boxes: only inside `Screen`, `KeyboardScroll` or `Sheet` (`ui.tsx`), which keep them above the keyboard. A plain `ScrollView` leaves them behind it.
- Units per user (lb/kg); plates and rounding follow the unit.
- Keep copy plain and specific; sentence case.
- Animation and gestures: Reanimated + Gesture Handler (v3 hooks), shared values through `.get()` / `.set()`. Their versions (and
  `react-native-worklets`) are pinned to what Expo Go contains; change them only with `npx expo install`.

## Verify before saying done
```sh
npx tsc --noEmit
npx eslint src
EXPO_OFFLINE=1 CI=1 npx expo export --platform web   # browser build of the same code
python3 scripts/serve-web.py dist                    # serves on :8765 with the COOP/COEP headers expo-sqlite needs
```
Then click through with Playwright (390×844). Tab screens stay mounted, so target `locator('visible=true')`.
The browser build checks screens and logic only; real-device behaviour needs the APK.
iPhones use the web build itself: for changes there, also run `node scripts/build-site.mjs` and test `serve-web.py site-build --pages` (`docs/WEB-APP.md`).

## Cloud-session constraints (Claude's sandbox)
- `api.expo.dev` is unreachable: run `EXPO_OFFLINE=1 npx expo install <pkg>` (uses Expo's bundled version pins).
- Claude can push branches but **not tags, releases or secrets**, and the Actions API is blocked.
  Build status is readable: `gh api repos/R-Mauricio13/glubby-fitness/commits/<sha>/check-runs`.
- No Android SDK here: APKs are built only by GitHub Actions.
- A fresh clone has no `node_modules`: run `npm ci` first (tsconfig extends `expo/tsconfig.base`).
- Ask RJ before pushing to `main` (every push to main builds an APK).

## Live testing (RJ's phone)
- RJ runs `node scripts/live.mjs --branch live` on his computer; Expo Go on his phone reloads on every push to `live`
  (~10–20 s). Setup: `docs/LIVE-TESTING.md`.
- With `--no-dev --minify` (APK-like speed) the phone doesn't reload by itself: RJ taps the gear → Reload. If a change still doesn't show, check the bundle at
  his phone's address contains it, then have him clear Expo Go's cache and rescan the QR (not "Recently opened").
- Push work in progress to `live` freely (no APK build). Merge to `main` only when RJ asks for an APK.
- Before adding a dependency, check it runs in Expo Go (docs: "Included in Expo Go"). If not, ask RJ: it means a dev build.
- His errors come as Expo Go red screens or terminal logs; ask for a screenshot.

## Build and release
- Every push to `main` builds a signed release APK (~18 min), downloadable from the run's Artifacts.
- RJ publishes a GitHub release (tag `vX.Y.Z`) → the workflow attaches `glubby-fitness-<version>-<sha>.apk`.
  Keep `expo.version` in app.json equal to the release version.
- Version numbers (RJ, 2027-01-01): `x.Y.0` for major feature updates (0.6.0 → 0.7.0), `x.y.Z` for a small release of fixes
  and little changes (0.6.0 → 0.6.1). Every web-app publish for iPhones that changes the app goes out on Android too, in the next
  release at the latest: publish the web app and build the APK from the same commit.
- Signing secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`,
  `ANDROID_KEY_ALIAS` (= `chaddify`, the app's working name when the key was made). RJ holds the keystore backup.
  Losing the key means users must uninstall to update.
- Android package `app.glubbyfitness` — never change it after users install.
