# Handoff

Update this at the end of every session: what changed, where things stand, what to do next.

## Where things stand — 2026-12-10, 11:30 (Toronto)

### This session (2026-12-10, late morning)
- Build `8c82952` on `main` passed (tsc + eslint clean on a fresh clone too).
- RJ wanted to test on his phone without waiting ~18 min per APK. Added **live testing**: Expo Go +
  `scripts/live.mjs` (runs `expo start --go`, pulls the followed branch every 8 s, reinstalls deps and restarts
  Metro if `package-lock.json` changes). Guide for RJ: `docs/LIVE-TESTING.md`. Tested here against a local
  remote: a pushed commit was pulled and Metro built the Android bundle. Not yet tried on RJ's phone.
- RJ got live testing working. First fix from his phone: tab bar sat under Android's navigation bar (fixed
  `height: 64` overrode the bottom inset). Tab bar and `Screen` now add `useSafeAreaInsets().bottom`.
- Then RJ asked for speed + flexible sets. Done (see PLAN/DECISIONS): data version out of context, focus-aware
  `useData`, no reload per workout swipe, React Compiler on (verified: screens compile, memo caches in the bundle);
  per-exercise warm-ups (off by default), 3 × 10 default, "+ Add a set" in workouts (today only).
  Browser click-through passed (program → exercise with warm-ups → workout → add/remove set → review).
- `live.mjs` now runs Expo's CLI with Node directly (Ctrl+C via npx didn't reach Expo) and restarts with `--clear`
  when app.json/babel/metro config changes. RJ's running copy is the old script: he restarts it once by hand.
- New workflow: Claude pushes to the **`live`** branch (no APK build); `main` only when RJ wants an APK.

### Earlier (2026-12-09 → 12-10)
- Grilling session → `docs/DECISIONS.md`, `docs/PRD.md`, `docs/PLAN.md`. Built phase 1a. Renamed to Glubby Fitness.
- **Released v0.1.0**: https://github.com/R-Mauricio13/glubby-fitness/releases/tag/v0.1.0 (RJ has it installed).

## Next session, start here
1. Ask RJ whether the app feels faster on his phone and whether the new sets / warm-ups setup fits. Live testing
   works for him (`docs/LIVE-TESTING.md`); snags to remember: Expo Go vs SDK 58 (expo.dev/go), `--tunnel`, firewall.
2. Ask RJ how v0.1.0 / the Expo Go run behaves and fix what broke. Crashes and import problems before features.
   Push fixes to `live`; he sees them in seconds.
3. Then pick next work with RJ from `docs/PLAN.md` → "Phase 1a · still to do", or start phase 1b
   (accounts and sync; RJ creates a free Supabase project first, walk him through it).
4. When RJ wants an APK for testers: merge `live` into `main`, bump `expo.version`, he publishes release `v0.1.x`.

## Open questions for RJ
See `docs/PRD.md` → Open questions (custom set as % of another set, comments on private accounts, Supabase tier,
account deletion flow).

## Gotchas
- Expo Go has its own data, separate from the installed APK; RJ needs to import his backup there too.
- See `CLAUDE.md` → Cloud-session constraints: Claude can't push tags, create releases or set secrets.
- A fresh clone has no `node_modules`: run `npm ci` before `tsc`/`eslint` (the tsconfig extends `expo/tsconfig.base`).
- The old Claude Doc spec is no longer updated; `docs/PRD.md` is the source of truth.
